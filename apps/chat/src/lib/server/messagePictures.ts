/**
 * Takes the files of pasted pictures out of Storage. Freedi's Storage rules let
 * nobody delete there, so the server does it.
 */
import { picturePathOf } from '$lib/chat/pictures';
import { adminBucket } from './firebaseAdmin';

/**
 * Deletes the files behind these addresses, but only those that this person put
 * in this group: anybody can write the address of somebody else's picture in a
 * message of their own. The message has changed already, so a failure here is
 * logged and undoes nothing.
 */
export async function deletePictures(uid: string, groupId: string, addresses: string[]): Promise<void> {
	await Promise.all(
		addresses.map(async (address) => {
			const path = picturePathOf(address, groupId);
			if (!path) return;
			try {
				const file = adminBucket().file(path);
				const [{ metadata }] = await file.getMetadata();
				if (metadata?.uploadedBy === uid) await file.delete();
			} catch (e) {
				// Gone already: the same picture was in another message of theirs.
				if ((e as { code?: number }).code === 404) return;
				console.error('[chat] picture of a deleted message not removed:', e instanceof Error ? e.message : e);
			}
		}),
	);
}
