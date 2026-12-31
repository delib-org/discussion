/**
 * Tells the group's members what was decided on a question. The chat does this
 * itself on every project: Freedi-app's functions tell of new statements only.
 */
import { Collections, NotificationFrequency, NotificationTriggerType, SourceApp } from '@freedi/shared-types';
import type { NotificationType, Statement } from '@freedi/shared-types';
import { questionPath } from '$lib/groups/model';
import { decidedNoticeId, isDecidedNotice, type Decision } from '$lib/groups/questions';
import { adminDb } from './firebaseAdmin';
import { othersIn, pushTo, settingsOf } from './groupPush';

/** Firestore takes at most this many writes in one batch. */
const MAX_BATCH = 500;
const MAX_BODY_LENGTH = 140;
const MAX_TITLE_LENGTH = 80;

/** The discussion is open again: the bell must not go on saying what was decided. */
export async function takeBackDecided(questionId: string): Promise<void> {
	const notices = adminDb.collection(Collections.inAppNotifications);
	const { docs } = await notices.where('parentId', '==', questionId).get();
	const stale = docs.map((d) => d.id).filter((notificationId) => isDecidedNotice({ notificationId }));
	for (let i = 0; i < stale.length; i += MAX_BATCH) {
		const batch = adminDb.batch();
		for (const id of stale.slice(i, i + MAX_BATCH)) batch.delete(notices.doc(id));
		await batch.commit();
	}
}

export async function tellDecided(group: Statement, question: Statement, decision: Decision, photoURL: string | null): Promise<void> {
	const { statementId: questionId } = question;
	const now = Date.now();
	// Whoever set a timer did not see it end.
	const members = (await othersIn(group.statementId, decision.auto ? '' : decision.byUid)).filter((sub) => (sub.mutedUntil ?? 0) <= now);
	if (members.length === 0) return;
	const settings = await settingsOf(members.map((sub) => sub.userId));
	const text = decision.chosen.map((c) => c.text).join(' · ');
	const targetPath = questionPath(group.statementId, questionId);

	const told = members.filter((sub) => {
		const own = settings.get(sub.userId);

		return !own?.muted && own?.defaultChannels?.inApp !== false && sub.notificationFrequency !== NotificationFrequency.NONE;
	});
	for (let i = 0; i < told.length; i += MAX_BATCH) {
		const batch = adminDb.batch();
		for (const { userId } of told.slice(i, i + MAX_BATCH)) {
			const notificationId = decidedNoticeId(userId, questionId);
			const notice: NotificationType = {
				userId,
				// The question and not the group, whose messages the bell leaves to the group's own count.
				parentId: questionId,
				parentStatement: question.statement,
				statementType: question.statementType,
				text,
				creatorId: decision.byUid,
				creatorName: decision.byName,
				creatorImage: photoURL,
				createdAt: decision.at,
				read: false,
				notificationId,
				// Not the question: its own pop-up was shown already, and each statement gets one.
				statementId: decision.chosen[0].id,
				viewedInList: false,
				viewedInContext: false,
				triggerType: NotificationTriggerType.STATEMENT_REPLY,
				sourceApp: SourceApp.CHAT,
				targetPath,
			};
			batch.set(adminDb.collection(Collections.inAppNotifications).doc(notificationId), notice);
		}
		await batch.commit();
	}

	await pushTo(members, settings, {
		title: question.statement.slice(0, MAX_TITLE_LENGTH),
		body: `${decision.byName}: ${text}`.slice(0, MAX_BODY_LENGTH),
		url: targetPath,
		tag: `decided-${questionId}`,
	});
}
