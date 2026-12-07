/**
 * Account deletion (required by Google Play and the App Store).
 *
 * Decided with Tal (2026-12-07):
 *  - The WizCol account is shared by every WizCol app (same Firebase project),
 *    so deleting it removes the user everywhere.
 *  - What they wrote stays in the discussions, shown as "Deleted user": their
 *    name, email and photo are removed from every message and evaluation.
 *  - Personal records are deleted: profile, push tokens, follows, in-app
 *    notifications, notification settings, and finally the auth user.
 *
 * Runs with the Admin SDK (bypasses rules). Idempotent: running it again after a
 * partial failure finishes the job.
 */
import { Collections } from '@freedi/shared-types';
import type { DocumentReference, Query, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from './firebaseAdmin';
import { CHAT_REPORTS_COLLECTION } from '$lib/moderation';

/** Display name shown on messages of a deleted account. */
export const DELETED_USER_NAME = 'Deleted user';

/** Firestore batch limit is 500 writes; stay under it. */
const PAGE_SIZE = 400;

export function anonymizedUser(uid: string): {
	uid: string;
	displayName: string;
	email: null;
	photoURL: null;
	isAnonymous: true;
} {
	return { uid, displayName: DELETED_USER_NAME, email: null, photoURL: null, isAnonymous: true };
}

type PageWrite = (ref: DocumentReference) => { kind: 'delete' } | { kind: 'update'; data: Record<string, unknown> };

/**
 * Apply a write to every doc matching `query`, a page at a time. The query must
 * stop matching a doc once it is written (deleted, or the anonymized flag set),
 * otherwise the loop would never end — hence `alreadyDone` for updates.
 */
async function forEachPage(
	query: Query,
	write: PageWrite,
	alreadyDone: (data: Record<string, unknown>) => boolean = () => false,
): Promise<number> {
	let total = 0;
	let cursor: QueryDocumentSnapshot | undefined;

	for (;;) {
		const page = await (cursor ? query.startAfter(cursor) : query).limit(PAGE_SIZE).get();
		if (page.empty) break;

		const batch = adminDb.batch();
		let writes = 0;
		for (const doc of page.docs) {
			if (alreadyDone(doc.data())) continue;
			const op = write(doc.ref);
			if (op.kind === 'delete') batch.delete(doc.ref);
			else batch.update(doc.ref, op.data);
			writes++;
		}
		if (writes > 0) await batch.commit();
		total += writes;

		if (page.size < PAGE_SIZE) break;
		cursor = page.docs[page.docs.length - 1];
	}

	return total;
}

function isAnonymized(field: unknown): boolean {
	return (
		typeof field === 'object' &&
		field !== null &&
		(field as Record<string, unknown>).displayName === DELETED_USER_NAME
	);
}

export interface DeletionReport {
	statementsAnonymized: number;
	evaluationsAnonymized: number;
	pushTokensDeleted: number;
	subscriptionsDeleted: number;
	notificationsDeleted: number;
}

export async function deleteAccount(uid: string): Promise<DeletionReport> {
	if (!uid) throw new Error('deleteAccount: missing uid');
	const anon = anonymizedUser(uid);
	const now = Date.now();

	const statementsAnonymized = await forEachPage(
		adminDb.collection(Collections.statements).where('creatorId', '==', uid),
		() => ({ kind: 'update', data: { creator: anon, lastUpdate: now } }),
		(data) => isAnonymized(data.creator),
	);

	const evaluationsAnonymized = await forEachPage(
		adminDb.collection(Collections.evaluations).where('evaluatorId', '==', uid),
		() => ({ kind: 'update', data: { evaluator: anon, updatedAt: now } }),
		(data) => isAnonymized(data.evaluator),
	);

	const pushTokensDeleted = await forEachPage(
		adminDb.collection(Collections.pushNotifications).where('userId', '==', uid),
		() => ({ kind: 'delete' }),
	);

	const subscriptionsDeleted = await forEachPage(
		adminDb.collection(Collections.statementsSubscribe).where('userId', '==', uid),
		() => ({ kind: 'delete' }),
	);

	const notificationsDeleted = await forEachPage(
		adminDb.collection(Collections.inAppNotifications).where('userId', '==', uid),
		() => ({ kind: 'delete' }),
	);

	// Reports they filed stay for moderation, without saying who filed them.
	await forEachPage(
		adminDb.collection(CHAT_REPORTS_COLLECTION).where('reporterId', '==', uid),
		() => ({ kind: 'update', data: { reporterId: 'deleted' } }),
	);

	await adminDb.collection(Collections.notificationSettings).doc(uid).delete();
	await adminDb.collection(Collections.users).doc(uid).delete();

	// Last: once the auth user is gone the person can no longer sign in, so every
	// earlier step must already have succeeded (a retry needs a valid session).
	await adminAuth.revokeRefreshTokens(uid).catch(() => undefined);
	try {
		await adminAuth.deleteUser(uid);
	} catch (error) {
		const code = (error as { code?: string }).code;
		if (code !== 'auth/user-not-found') throw error;
	}

	return {
		statementsAnonymized,
		evaluationsAnonymized,
		pushTokensDeleted,
		subscriptionsDeleted,
		notificationsDeleted,
	};
}
