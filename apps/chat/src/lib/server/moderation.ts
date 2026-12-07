/**
 * Report a message / block a user. Server-side with the Admin SDK so no
 * Firestore rules change is needed: reports are write-only for users and the
 * blocked list lives on the user's own profile doc.
 */
import { Collections } from '@freedi/shared-types';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin';
import { getStatement } from './conversation';
import type { SessionUser } from './writeActions';
import {
	CHAT_REPORTS_COLLECTION,
	REPORT_NOTE_MAX,
	type ChatReport,
	type ReportReason,
} from '$lib/moderation';

export async function reportStatement(
	user: SessionUser,
	statementId: string,
	reason: ReportReason,
	note = '',
): Promise<string> {
	const statement = await getStatement(statementId);
	if (!statement) throw new Error('Message not found');

	const ref = adminDb.collection(CHAT_REPORTS_COLLECTION).doc();
	const report: ChatReport = {
		reportId: ref.id,
		reason,
		note: note.slice(0, REPORT_NOTE_MAX),
		reporterId: user.uid,
		statementId,
		parentId: statement.parentId,
		reportedUserId: statement.creatorId,
		statementText: statement.statement,
		status: 'open',
		createdAt: Date.now(),
	};
	await ref.set(report);

	return ref.id;
}

export async function setBlocked(user: SessionUser, targetUid: string, blocked: boolean): Promise<void> {
	if (!targetUid || targetUid === user.uid) throw new Error('Invalid user');

	await adminDb
		.collection(Collections.users)
		.doc(user.uid)
		.set(
			{ blockedUserIds: blocked ? FieldValue.arrayUnion(targetUid) : FieldValue.arrayRemove(targetUid) },
			{ merge: true },
		);
}

export async function getBlockedUserIds(uid: string): Promise<string[]> {
	const snap = await adminDb.collection(Collections.users).doc(uid).get();
	const ids = snap.data()?.blockedUserIds;

	return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}
