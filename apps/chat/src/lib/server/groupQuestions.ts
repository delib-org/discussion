/**
 * Questions to a group (admin SDK, like every write): making one of a message, suggesting and
 * changing a solution, rating, ending with what was chosen, opening again, and deleting.
 * Spec: docs/ia/chat-groups-communities.md §22.
 */
import { error } from '@sveltejs/kit';
import { Collections, SourceApp, StatementType, createStatementObject, getRandomUID } from '@freedi/shared-types';
import type { Evaluation, Role, Statement } from '@freedi/shared-types';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { splitPictures } from '$lib/chat/pictures';
import { addEvent, eventsOf, type GroupEvent } from '$lib/groups/events';
import { branchParents, canPost, canReact, isGroup, isGroupQuestion, isMessage } from '$lib/groups/model';
import {
	MAX_QUESTION_LENGTH,
	MAX_SOLUTIONS,
	MAX_SOLUTION_LENGTH,
	OWN_RATING,
	cleanText,
	decisionOf,
	isSolution,
	mayDecide,
	mayDelete,
	repliesBefore,
	solutionCountOf,
	timerOf,
	type Decision,
	type GroupQuestion,
	type Rating,
} from '$lib/groups/questions';
import { isHidden } from '$lib/groups/hidden';
import { fullText, linesFrom } from '$lib/groups/messageText';
import { slowModeOf, slowModePlace, waitsInSlowMode } from '$lib/groups/slowMode';
import { getStatement } from './conversation';
import { adminDb } from './firebaseAdmin';
import { readAccessOf } from './groups';
import { readParagraphs } from './messageBody';
import { HIDDEN, setCopies } from './messageEdit';
import { takeBackDecided, tellDecided } from './questionNotices';
import { writeInTurn } from './slowMode';
import { refuseSuspended } from './suspensions';
import { countRating } from './withoutFunctions';
import type { SessionUser } from './writeActions';

/** What `questionTimer.ts` has to end, and when. Only this server reads it. */
export const DEADLINES = 'chatDeadlines';

export const statementRef = (id: string) => adminDb.collection(Collections.statements).doc(id);
const evaluations = () => adminDb.collection(Collections.evaluations);

interface Place {
	group: Statement;
	role: Role | null;
	communityRole: Role | null;
}

/** The group, once this person may do this in it. */
export async function groupFor(user: SessionUser, groupId: string, may: 'post' | 'rate'): Promise<Place> {
	const group = await getStatement(groupId);
	if (!group || !isGroup(group) || group.hide) throw error(404, 'Group not found');
	const { role, communityRole, readable } = await readAccessOf(group, group.parentId, user.uid);
	const allowed = may === 'post' ? canPost(group, role, communityRole) : canReact(role, communityRole);
	if (!readable || !allowed) throw error(403, may === 'post' ? 'You cannot post in this group' : 'You cannot do this in this group');
	await refuseSuspended(user.uid, [groupId, group.parentId]);

	return { group, role, communityRole };
}

async function questionOf(tx: Transaction, groupId: string, questionId: string): Promise<GroupQuestion> {
	const question = (await tx.get(statementRef(questionId))).data() as GroupQuestion | undefined;
	if (!question || !isGroupQuestion(question) || question.parentId !== groupId) throw error(404, 'Question not found');

	return question;
}

/** Read inside the transaction: it may have ended a moment ago. */
export async function openQuestion(tx: Transaction, groupId: string, questionId: string): Promise<GroupQuestion> {
	const question = await questionOf(tx, groupId, questionId);
	// Past its time nobody changes the result any more, also when it is not written yet.
	const timer = timerOf(question);
	if (decisionOf(question) || (timer && timer.at <= Date.now())) throw error(409, 'This discussion has ended');

	return question;
}

async function solutionOf(tx: Transaction, questionId: string, solutionId: string): Promise<Statement> {
	const solution = (await tx.get(statementRef(solutionId))).data() as Statement | undefined;
	if (!solution || !isSolution(solution) || solution.parentId !== questionId) throw error(404, 'Solution not found');

	return solution;
}

function checkedText(value: string, max: number): string {
	const text = cleanText(value);
	if (!text) throw error(400, 'Write something first');
	if (text.length > max) throw error(400, 'The text is too long');

	return text;
}

function build(user: SessionUser, group: Statement, statement: string, place: { type: StatementType; parentId: string; parents: string[] }): Statement {
	const built = createStatementObject({
		statement,
		statementType: place.type,
		parentId: place.parentId,
		topParentId: group.topParentId || group.parentId,
		parents: place.parents,
		parentAccessScope: group.accessScope,
		creatorId: user.uid,
		// No e-mail: everybody in the group can read this document.
		creator: { uid: user.uid, displayName: user.displayName ?? 'Anonymous', photoURL: user.photoURL ?? null, isAnonymous: false },
		sourceApp: SourceApp.CHAT,
	});
	if (!built) throw error(500, 'Failed to build statement');

	return built;
}

const waitOf = ({ group, role, communityRole }: Place) => (waitsInSlowMode(role, communityRole) ? slowModeOf(group) : 0);

/**
 * Turns a message of the group's conversation into a question to the group. It
 * is the same document, so it keeps its place, was counted as unread already and
 * costs no turn in slow mode. `value` are the writer's new words for it: an admin
 * who does this to somebody else's message does not change what they wrote.
 */
export async function turnIntoQuestion(user: SessionUser, groupId: string, messageId: string, value?: string): Promise<void> {
	if (!messageId || messageId.includes('/')) throw error(404, 'Message not found');
	const { role, communityRole } = await groupFor(user, groupId, 'post');

	await adminDb.runTransaction(async (tx) => {
		const message = (await tx.get(statementRef(messageId))).data() as Statement | undefined;
		if (!message || message.parentId !== groupId) throw error(404, 'Message not found');
		// Somebody else was faster, or it was pressed twice.
		if (isGroupQuestion(message)) return;
		if (!isMessage(message)) throw error(404, 'Message not found');
		if (!mayDecide(message, user.uid, role, communityRole)) throw error(403, 'Only the person who wrote it and admins can turn a message into a question');
		if (message.deletedAt) throw error(409, 'This message was deleted');
		const hidden = (await tx.get(adminDb.collection(HIDDEN).doc(messageId))).exists;
		if (hidden || isHidden(message)) throw error(409, 'This message was hidden by an admin');
		const group = (await tx.get(statementRef(groupId))).data() as Statement | undefined;
		if (!group) throw error(404, 'Group not found');
		const paragraphs = await readParagraphs(tx, messageId);

		// A question is words: the pictures of the message are left out.
		const before = cleanText(splitPictures(fullText(linesFrom(paragraphs.map((p) => p.data))(message))).words);
		const text = checkedText(message.creatorId === user.uid && value !== undefined ? value : before, MAX_QUESTION_LENGTH);
		const now = Date.now();
		const byName = user.displayName ?? 'Anonymous';
		const event: GroupEvent = { id: getRandomUID(), kind: 'asked', questionId: messageId, question: text, byUid: user.uid, byName, at: now };
		tx.update(statementRef(messageId), {
			statementType: StatementType.question,
			statement: text,
			// The question is one line: the later ones are in it now.
			description: FieldValue.delete(),
			sourceApp: SourceApp.CHAT,
			chatSolutions: 0,
			chatOthersSolutions: 0,
			chatRaters: 0,
			chatReplies: message.descendantMessageCount ?? 0,
			lastUpdate: now,
			...(text !== before && { editedAt: now }),
		});
		for (const { ref } of paragraphs) tx.delete(ref);
		tx.update(statementRef(groupId), {
			chatEvents: addEvent(eventsOf(group), event),
			lastUpdate: now,
			// The preview in the chat list.
			...(group.lastSubStatements && {
				lastSubStatements: group.lastSubStatements.map(({ description, ...entry }) =>
					entry.statementId === messageId
						? { ...entry, statement: text, statementType: StatementType.question }
						: { ...entry, ...(description !== undefined && { description }) },
				),
			}),
		});
	});
}

/** Whether this person rated a solution of this question before. */
async function ratedBefore(tx: Transaction, uid: string, questionId: string): Promise<boolean> {
	return !(await tx.get(evaluations().where('parentId', '==', questionId).where('evaluatorId', '==', uid).limit(1))).empty;
}

const ratingRef = (uid: string, solutionId: string) => evaluations().doc(`${uid}--${solutionId}`);

function saveRating(tx: Transaction, user: SessionUser, questionId: string, solutionId: string, rating: Rating): void {
	const ref = ratingRef(user.uid, solutionId);
	const saved: Evaluation = {
		evaluationId: ref.id,
		statementId: solutionId,
		parentId: questionId,
		evaluatorId: user.uid,
		// Anybody signed in can read a rating in Freedi: no e-mail address in it.
		evaluator: { uid: user.uid, displayName: user.displayName ?? 'Anonymous', isAnonymous: false },
		evaluation: rating,
		updatedAt: Date.now(),
	};
	tx.set(ref, saved);
}

/**
 * Adds a solution of my own to a question that is still open. It starts with my
 * highest rating. I can change that: somebody may write down an idea of others.
 */
export async function suggestSolution(user: SessionUser, groupId: string, questionId: string, value: string): Promise<string> {
	const text = checkedText(value, MAX_SOLUTION_LENGTH);
	const place = await groupFor(user, groupId, 'post');
	const solution = build(user, place.group, text, {
		type: StatementType.option,
		parentId: questionId,
		// As a reply in a branch: a new solution does not make the whole group unread.
		parents: branchParents({ statementId: questionId }),
	});
	await writeInTurn(user.uid, slowModePlace({ groupId, branchId: questionId }), waitOf(place), async (tx) => {
		const question = await openQuestion(tx, groupId, questionId);
		if (solutionCountOf(question) >= MAX_SOLUTIONS) throw error(409, 'This question has enough solutions');
		const isRater = await ratedBefore(tx, user.uid, questionId);
		tx.create(statementRef(solution.statementId), solution);
		tx.update(statementRef(questionId), {
			chatSolutions: FieldValue.increment(1),
			...(question.creatorId !== user.uid && { chatOthersSolutions: FieldValue.increment(1) }),
			...(!isRater && { chatRaters: FieldValue.increment(1) }),
		});
		saveRating(tx, user, questionId, solution.statementId, OWN_RATING);
		countRating(tx, statementRef(solution.statementId), solution, undefined, OWN_RATING);
	});

	return solution.statementId;
}

/** Only the writer changes a solution. Its ratings stay, and it is marked as edited. */
export async function editSolution(user: SessionUser, groupId: string, questionId: string, solutionId: string, value: string): Promise<void> {
	const text = checkedText(value, MAX_SOLUTION_LENGTH);
	await groupFor(user, groupId, 'post');
	await adminDb.runTransaction(async (tx) => {
		await openQuestion(tx, groupId, questionId);
		const solution = await solutionOf(tx, questionId, solutionId);
		if (solution.creatorId !== user.uid) throw error(403, 'You can only change your own solution');
		if (solution.statement === text) return;
		const now = Date.now();
		tx.update(statementRef(solutionId), { statement: text, editedAt: now, lastUpdate: now });
	});
}

/** Sets this person's rating of a solution. Sent as it is, not as a change, so a request that arrives twice does nothing. */
export async function rateSolution(user: SessionUser, groupId: string, questionId: string, solutionId: string, rating: Rating): Promise<void> {
	await groupFor(user, groupId, 'rate');
	await adminDb.runTransaction(async (tx) => {
		await openQuestion(tx, groupId, questionId);
		const solution = await solutionOf(tx, questionId, solutionId);
		const before = (await tx.get(ratingRef(user.uid, solutionId))).data() as Evaluation | undefined;
		if (before?.evaluation === rating) return;
		const isRater = before !== undefined || (await ratedBefore(tx, user.uid, questionId));
		saveRating(tx, user, questionId, solutionId, rating);
		if (!isRater) tx.update(statementRef(questionId), { chatRaters: FieldValue.increment(1) });
		countRating(tx, statementRef(solutionId), solution, before?.evaluation, rating);
	});
}

/** Inside a transaction, after its reads: writes what was chosen on the question, and a grey line in the group. */
export function endIn(
	tx: Transaction,
	group: Statement,
	question: Statement,
	solutions: Statement[],
	{ byUid, byName }: { byUid: string; byName: string },
	auto = false,
): Decision {
	const { statementId: questionId } = question;
	const now = Date.now();
	const by = { byUid, byName, at: now, ...(auto && { auto }) };
	const decision: Decision = { chosen: solutions.map((s) => ({ id: s.statementId, text: s.statement })), ...by };
	const event: GroupEvent = { id: getRandomUID(), kind: 'decided', questionId, question: question.statement, ...by };
	tx.update(statementRef(questionId), { chatDecision: decision, chatTimer: FieldValue.delete(), lastUpdate: now });
	tx.update(statementRef(group.statementId), { chatEvents: addEvent(eventsOf(group), event), lastUpdate: now });
	tx.delete(adminDb.collection(DEADLINES).doc(questionId));

	return decision;
}

/** Ends the discussion with these solutions, and tells the group. */
export async function decide(user: SessionUser, groupId: string, questionId: string, solutionIds: string[]): Promise<void> {
	const ids = [...new Set(solutionIds)];
	if (ids.length === 0) throw error(400, 'Choose at least one solution');
	if (ids.length > MAX_SOLUTIONS) throw error(400, 'Too many solutions');
	const { group, role, communityRole } = await groupFor(user, groupId, 'rate');

	const ended = await adminDb.runTransaction(async (tx) => {
		const question = await openQuestion(tx, groupId, questionId);
		if (!mayDecide(question, user.uid, role, communityRole)) throw error(403, 'Only the person who asked and admins can end the discussion');
		const solutions = await Promise.all(ids.map((id) => solutionOf(tx, questionId, id)));
		const fresh = (await tx.get(statementRef(groupId))).data() as Statement | undefined;
		if (!fresh) throw error(404, 'Group not found');

		const decision = endIn(tx, fresh, question, solutions, { byUid: user.uid, byName: user.displayName ?? 'Anonymous' });

		return { question, decision };
	});

	// It is stored by now: a failure here must not look as if it was not.
	await tellDecided(group, ended.question, ended.decision, user.photoURL ?? null).catch((e) =>
		console.error('[chat] group not told of the decision:', e instanceof Error ? e.message : e),
	);
}

/**
 * Opens an ended discussion again, with all its solutions and ratings. The result
 * leaves the card. The group sees a grey line, and no notice is sent.
 */
export async function reopen(user: SessionUser, groupId: string, questionId: string): Promise<void> {
	const { role, communityRole } = await groupFor(user, groupId, 'rate');

	await adminDb.runTransaction(async (tx) => {
		const question = await questionOf(tx, groupId, questionId);
		if (!mayDecide(question, user.uid, role, communityRole)) throw error(403, 'Only the person who asked and admins can reopen the discussion');
		// Somebody else was faster: it is open, as asked.
		if (!decisionOf(question)) return;
		const fresh = (await tx.get(statementRef(groupId))).data() as Statement | undefined;
		if (!fresh) throw error(404, 'Group not found');

		const now = Date.now();
		const byName = user.displayName ?? 'Anonymous';
		const event: GroupEvent = { id: getRandomUID(), kind: 'reopened', questionId, question: question.statement, byUid: user.uid, byName, at: now };
		tx.update(statementRef(questionId), { chatDecision: FieldValue.delete(), lastUpdate: now });
		tx.update(statementRef(groupId), { chatEvents: addEvent(eventsOf(fresh), event), lastUpdate: now });
	});

	// It is open by now: a failure here must not look as if it was not.
	await takeBackDecided(questionId).catch((e) =>
		console.error('[chat] old notices of the decision were not removed:', e instanceof Error ? e.message : e),
	);
}

/**
 * Deletes my question, while all its solutions are mine. It is a deleted message
 * again, in its place, so the replies it had stay within reach. The words are
 * taken out of the stored documents, and out of the group's grey lines.
 */
export async function deleteQuestion(user: SessionUser, groupId: string, questionId: string): Promise<void> {
	await groupFor(user, groupId, 'post');

	const solutionIds = await adminDb.runTransaction(async (tx) => {
		const question = await questionOf(tx, groupId, questionId);
		if (question.creatorId !== user.uid) throw error(403, 'You can only delete your own question');
		const under = await tx.get(
			adminDb.collection(Collections.statements).where('parentId', '==', questionId).where('statementType', '==', StatementType.option),
		);
		const solutions = under.docs.map((d) => d.data() as Statement).filter(isSolution);
		if (!mayDelete(question, solutions, user.uid)) throw error(409, 'Others have suggested solutions, so the question cannot be deleted');
		const group = (await tx.get(statementRef(groupId))).data() as Statement | undefined;
		if (!group) throw error(404, 'Group not found');

		const now = Date.now();
		tx.update(statementRef(questionId), {
			statementType: StatementType.statement,
			statement: '',
			deletedAt: now,
			lastUpdate: now,
			// The number under a message: its replies, without the solutions.
			descendantMessageCount: repliesBefore(question),
			...Object.fromEntries(
				['description', 'editedAt', 'reactions', 'mentions', 'replyTo', 'chatSolutions', 'chatOthersSolutions', 'chatRaters', 'chatReplies', 'chatDecision', 'chatTimer'].map(
					(field) => [field, FieldValue.delete()],
				),
			),
		});
		for (const { statementId } of solutions) tx.update(statementRef(statementId), { statement: '', hide: true, deletedAt: now, lastUpdate: now });
		tx.delete(adminDb.collection(DEADLINES).doc(questionId));
		tx.update(statementRef(groupId), {
			chatEvents: eventsOf(group).filter((e) => !('questionId' in e && e.questionId === questionId)),
			lastUpdate: now,
			...(group.lastSubStatements && { lastSubStatements: group.lastSubStatements.filter((entry) => entry.statementId !== questionId) }),
		});

		return solutions.map((s) => s.statementId);
	});

	// It is deleted by now. `setCopies` logs its own failures.
	await takeBackDecided(questionId).catch((e) =>
		console.error('[chat] notices of a deleted question were not removed:', e instanceof Error ? e.message : e),
	);
	await setCopies(questionId, '', solutionIds);
}
