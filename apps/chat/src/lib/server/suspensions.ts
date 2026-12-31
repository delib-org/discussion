/**
 * Who is suspended, and until when. `chatSuspensions/{uid}--{group or community}`
 * is read and written by the server only: Freedi's rules refuse every collection
 * they do not name. It ends by itself, as only its time counts, and leaving the
 * group and joining again does not touch it.
 *
 * `suspendedMembers/{uid}` says the same in one document per person. Freedi's rules
 * read it, so that a suspended member cannot write through the Freedi app, or
 * straight to the database, either. They have room for one read only.
 */
import { error } from '@sveltejs/kit';
import { subscriptionIdOf } from '$lib/groups/model';
import type { Suspended } from '$lib/groups/suspensions';
import { adminDb } from './firebaseAdmin';

const SUSPENSIONS = 'chatSuspensions';

export interface SuspensionRecord extends Suspended {
	uid: string;
	/** The group, or the community for all its groups. */
	placeId: string;
	byUid: string;
	at: number;
}

export const suspensionRef = (uid: string, placeId: string) =>
	adminDb.collection(SUSPENSIONS).doc(subscriptionIdOf(uid, placeId));

/** For Freedi's rules (`notSuspendedOn` in its firestore.rules): change the two together. */
export interface SuspendedMemberRecord {
	uid: string;
	/** The last of `places` to end. */
	until: number;
	/** Until when, for each group, or community for all its groups. */
	places: Record<string, number>;
}

export const suspendedMemberRef = (uid: string) => adminDb.collection('suspendedMembers').doc(uid);

/** The record with these places set, or taken out when null, and without what is over. Null when nothing is left. */
export function withPlaces(
	uid: string,
	before: SuspendedMemberRecord | undefined,
	changes: Record<string, number | null>,
): SuspendedMemberRecord | null {
	const now = Date.now();
	const places = Object.fromEntries(
		Object.entries({ ...before?.places, ...changes }).filter((entry): entry is [string, number] => (entry[1] ?? 0) > now),
	);
	const ends = Object.values(places);

	return ends.length ? { uid, until: Math.max(...ends), places } : null;
}

const isOver = ({ until }: Suspended) => until <= Date.now();

/** The suspension of this person that counts in any of these places: the one that ends last. */
export async function suspensionOf(uid: string, placeIds: string[]): Promise<Suspended | null> {
	const snaps = await adminDb.getAll(...placeIds.map((id) => suspensionRef(uid, id)));
	const [last] = snaps
		.flatMap((snap) => (snap.exists ? [snap.data() as SuspensionRecord] : []))
		.filter((record) => !isOver(record))
		.sort((a, b) => b.until - a.until);

	return last ? { until: last.until, reason: last.reason } : null;
}

export async function refuseSuspended(uid: string, placeIds: string[]): Promise<void> {
	if (await suspensionOf(uid, placeIds)) throw error(403, 'You are suspended here');
}

/** Everybody who is suspended in one of these places now. */
export async function suspendedIn(placeIds: string[]): Promise<SuspensionRecord[]> {
	const found = await adminDb.collection(SUSPENSIONS).where('placeId', 'in', placeIds).get();

	return found.docs.map((doc) => doc.data() as SuspensionRecord).filter((record) => !isOver(record));
}
