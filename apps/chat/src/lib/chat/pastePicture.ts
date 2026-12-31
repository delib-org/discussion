/** From the clipboard, or a dropped file, to Storage. Browser only. */
import { getRandomUID } from '@freedi/shared-types';
import { currentUser, storageAuthed } from '$lib/firebaseClient';
import { picturePath } from './pictures';

/** The longer side, in pixels. Enough to read a screenshot, small enough for a phone. */
const MAX_SIDE = 1920;
/** Freedi's Storage rules refuse 5 MB and more. */
const MAX_BYTES = 5 * 1024 * 1024 - 1;
const QUALITY = 0.85;
const ENDING: Record<string, string> = {
	'image/webp': 'webp',
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/gif': 'gif',
};

export class PictureTooLarge extends Error {}

/**
 * The pictures that a paste brings. None when it brings words too: Word and
 * Excel copy a picture of the text beside the text itself, and the text is meant.
 */
export function pastedPictures(clipboard: Pick<DataTransfer, 'files' | 'getData'> | null): File[] {
	if (!clipboard || clipboard.getData('text/plain').trim()) return [];

	return picturesAmong(clipboard.files);
}

export function picturesAmong(files: Iterable<File>): File[] {
	return [...files].filter((file) => file.type.startsWith('image/'));
}

/** The size to draw a picture in: never larger than it is. */
export function fitSize(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
	const scale = Math.min(1, max / Math.max(width, height));

	return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Smaller, and drawn anew, which also leaves out where a photo was taken. A GIF stays as it is, or it would stop moving. */
async function prepare(file: File): Promise<Blob> {
	if (file.type === 'image/gif') return file;
	const bitmap = await createImageBitmap(file);
	const canvas = document.createElement('canvas');
	Object.assign(canvas, fitSize(bitmap.width, bitmap.height));
	const context = canvas.getContext('2d');
	if (!context) throw new Error('No canvas');
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const as = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, QUALITY));
	// Safari cannot write WebP and gives a PNG instead, which can be large.
	const small = await as('image/webp');
	const blob = small && small.size <= MAX_BYTES ? small : await as('image/jpeg');
	if (!blob) throw new Error('The picture could not be drawn');

	return blob;
}

/** Stores the picture and returns its address. */
export async function uploadPicture(groupId: string, file: File): Promise<string> {
	const blob = await prepare(file);
	if (blob.size > MAX_BYTES) throw new PictureTooLarge();
	const [storage, me] = await Promise.all([storageAuthed(), currentUser()]);
	if (!me) throw new Error('Not signed in');
	const { getDownloadURL, ref, uploadBytes } = await import('firebase/storage');
	const place = ref(storage, picturePath(groupId, `${getRandomUID()}.${ENDING[blob.type]}`));
	// Whose it is: the server deletes it only with a message of the same person.
	await uploadBytes(place, blob, { contentType: blob.type, customMetadata: { uploadedBy: me.uid } });

	return getDownloadURL(place);
}
