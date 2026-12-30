/**
 * Questions to a group (admin SDK, like every write): asking, suggesting and
 * changing a solution, rating, ending with what was chosen, and opening again.
 * Spec: docs/ia/chat-groups-communities.md §22.
 */
import { error } from '@sveltejs/kit';
import { Collections, SourceApp, StatementType, createStatementObject, getRandomUID } from '@freedi/shared-types';
import type { Evaluation, Role, Statement } from '@freedi/shared-types';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { addEvent, eventsOf, type GroupEvent } from '$lib/groups/events';
import { branchParents, canPost, canReact, isGroup, isGroupQuestion, subscriptionIdOf } from '$lib/groups/model';
import {
	MAX_QUESTION_LENGTH,
	MAX_SOLUTIONS,
	MAX_SOLUTION_LENGTH,
	cleanText,
	decisionOf,
	isSolution,
	mayDecide,
	solutionCountOf,
	type Decision,
	type GroupQuestion,
	type Rating,
} from '$lib/groups/questions';
import { slowModeOf, slowModePlace, waitsInSlowMode, type LastMessage } from '$lib/groups/slowMode';
import { getStatement } from './conversation';
import { adminDb } from './firebaseAdmin';
import { readAccessOf } from './groups';
import { takeBackDecided, tellDecided } from './questionNotices';
import { writeInTurn } from './slowMode';
import { refuseSuspended } from './suspensions';
import { afterQuestion, countRating } from './withoutFunctions';
import type { SessionUser } from './writeActions';

const statementRef = (id: string) => adminDb.collection(Collections.statements).doc(id);
const evaluations = () => adminDb.collection(Collections.evaluations);

interface Place {
	group: Statement;
	role: Role | null;
	communityRole: Role | null;
}

/** The group, once this person may do this in it. */
async function groupFor(user: SessionUser, groupId: string, may: 'post' | 'rate'): Promise<Place> {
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
async function openQuestion(tx: Transaction, groupId: string, questionId: string): Promise<GroupQuestion> {
	const question = await questionOf(tx, groupId, questionId);
	if (decisionOf(question)) throw error(409, 'This discussion has ended');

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

/** Asks the group. In slow mode a question is a message like any other. */
export async function askQuestion(
	user: SessionUser,
	groupId: string,
	value: string,
): Promise<{ questionId: string; lastMessage: LastMessage }> {
	const text = checkedText(value, MAX_QUESTION_LENGTH);
	const place = await groupFor(user, groupId, 'post');
	const { group } = place;
	const question: GroupQuestion = {
		...build(user, group, text, {
			type: StatementType.question,
			parentId: groupId,
			parents: [...(group.parents ?? []), groupId],
		}),
		chatSolutions: 0,
		chatRaters: 0,
	};
	// A community admin may ask in a group without being a member of it.
	const mine = adminDb.collection(Collections.statementsSubscribe).doc(subscriptionIdOf(user.uid, groupId));
	const isMember = (await mine.get()).exists;

	const at = await writeInTurn(user.uid, slowModePlace({ groupId }), waitOf(place), (tx) => {
		tx.create(statementRef(question.statementId), question);
		// Freedi's functions count messages and answers as unread, but not questions.
		tx.update(statementRef(groupId), { descendantMessageCount: FieldValue.increment(1) });
		if (isMember) tx.update(mine, { seenMessageCount: FieldValue.increment(1) });
	});
	await afterQuestion(question);

	return { questionId: question.statementId, lastMessage: { at, now: Date.now() } };
}

/** Adds a solution of my own to a question that is still open. */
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
		tx.create(statementRef(solution.statementId), solution);
		tx.update(statementRef(questionId), { chatSolutions: FieldValue.increment(1) });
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
	const ref = evaluations().doc(`${user.uid}--${solutionId}`);
	await adminDb.runTransaction(async (tx) => {
		await openQuestion(tx, groupId, questionId);
		const solution = await solutionOf(tx, questionId, solutionId);
		if (solution.creatorId === user.uid) throw error(400, 'You cannot rate your own solution');
		const before = (await tx.get(ref)).data() as Evaluation | undefined;
		if (before?.evaluation === rating) return;
		const others = before
			? null
			: await tx.get(evaluations().where('parentId', '==', questionId).where('evaluatorId', '==', user.uid).limit(1));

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
		if (others?.empty) tx.update(statementRef(questionId), { chatRaters: FieldValue.increment(1) });
		countRating(tx, statementRef(solutionId), solution, before?.evaluation, rating);
	});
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

		const now = Date.now();
		const byName = user.displayName ?? 'Anonymous';
		const decision: Decision = {
			chosen: solutions.map((s) => ({ id: s.statementId, text: s.statement })),
			byUid: user.uid,
			byName,
			at: now,
		};
		const event: GroupEvent = { id: getRandomUID(), kind: 'decided', questionId, question: question.statement, byUid: user.uid, byName, at: now };
		tx.update(statementRef(questionId), { chatDecision: decision, lastUpdate: now });
		tx.update(statementRef(groupId), { chatEvents: addEvent(eventsOf(fresh), event), lastUpdate: now });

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
