/**
 * A question that ends by itself: at a set time the solutions with the highest
 * consensus are accepted. `chatTimer` on the question says when, for everybody
 * to see; `chatDeadlines/{questionId}` is this server's own list of what is due.
 * Spec: docs/ia/chat-groups-communities.md §22.
 */
import { error } from '@sveltejs/kit';
import { Collections, StatementType } from '@freedi/shared-types';
import type { Statement } from '@freedi/shared-types';
import { FieldValue } from 'firebase-admin/firestore';
import { isGroupQuestion } from '$lib/groups/model';
import { byConsensus, decisionOf, isSolution, isTimerTime, isTopCount, mayDecide, timerOf, type GroupQuestion, type Timer } from '$lib/groups/questions';
import { adminDb } from './firebaseAdmin';
import { DEADLINES, endIn, groupFor, openQuestion, statementRef } from './groupQuestions';
import { tellDecided } from './questionNotices';
import type { SessionUser } from './writeActions';

/** One call ends at most this many; the next one goes on. */
const MAX_AT_ONCE = 20;

const deadlineRef = (questionId: string) => adminDb.collection(DEADLINES).doc(questionId);

/** Sets when the question ends and how many solutions are accepted then, or with null turns that off. */
export async function setTimer(user: SessionUser, groupId: string, questionId: string, wanted: { at: number; top: number } | null): Promise<void> {
	if (wanted && !isTimerTime(wanted.at)) throw error(400, 'Choose a time in the future, up to 90 days ahead');
	if (wanted && !isTopCount(wanted.top)) throw error(400, 'Choose at least one solution');
	const { role, communityRole } = await groupFor(user, groupId, 'rate');

	await adminDb.runTransaction(async (tx) => {
		const question = await openQuestion(tx, groupId, questionId);
		if (!mayDecide(question, user.uid, role, communityRole)) throw error(403, 'Only the person who asked and admins can end the discussion');
		const now = Date.now();
		if (!wanted) {
			tx.update(statementRef(questionId), { chatTimer: FieldValue.delete(), lastUpdate: now });
			tx.delete(deadlineRef(questionId));

			return;
		}
		const timer: Timer = { at: wanted.at, top: wanted.top, byUid: user.uid, byName: user.displayName ?? 'Anonymous' };
		tx.update(statementRef(questionId), { chatTimer: timer, lastUpdate: now });
		tx.set(deadlineRef(questionId), { at: wanted.at, groupId });
	});
}

/** Ends all that is due. Called by several at once: each question ends once. */
export async function endDue(): Promise<number> {
	const due = await adminDb.collection(DEADLINES).where('at', '<=', Date.now()).limit(MAX_AT_ONCE).get();
	const ended = await Promise.all(
		due.docs.map((d) =>
			endByTimer(d.id, String(d.data()?.groupId)).catch((e) => {
				console.error('[chat] a question did not end by its timer:', e instanceof Error ? e.message : e);

				return false;
			}),
		),
	);

	return ended.filter(Boolean).length;
}

async function endByTimer(questionId: string, groupId: string): Promise<boolean> {
	const ended = await adminDb.runTransaction(async (tx) => {
		const question = (await tx.get(statementRef(questionId))).data() as GroupQuestion | undefined;
		const group = (await tx.get(statementRef(groupId))).data() as Statement | undefined;
		const timer = question && timerOf(question);
		if (!question || !group || !timer || !isGroupQuestion(question) || decisionOf(question)) {
			tx.delete(deadlineRef(questionId));

			return null;
		}
		// It was put off a moment ago.
		if (timer.at > Date.now()) return null;
		const under = await tx.get(
			adminDb.collection(Collections.statements).where('parentId', '==', questionId).where('statementType', '==', StatementType.option),
		);
		const top = byConsensus(under.docs.map((d) => d.data() as Statement).filter(isSolution)).slice(0, timer.top);
		if (top.length === 0) {
			// Nothing to accept: the discussion stays open, without a timer.
			tx.update(statementRef(questionId), { chatTimer: FieldValue.delete(), lastUpdate: Date.now() });
			tx.delete(deadlineRef(questionId));

			return null;
		}

		return { group, question, decision: endIn(tx, group, question, top, timer, true) };
	});
	if (!ended) return false;
	await tellDecided(ended.group, ended.question, ended.decision, null).catch((e) =>
		console.error('[chat] group not told of the decision:', e instanceof Error ? e.message : e),
	);

	return true;
}
