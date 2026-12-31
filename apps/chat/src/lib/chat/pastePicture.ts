/** From the clipboard, or a dropped or chosen file, to Storage. Browser only. */
import { getRandomUID } from '@freedi/shared-types';
import { currentUser, storageAuthed } from '$lib/firebaseClient';
import { picturePath } from './pictures';

/** Freedi's Storage rules refuse 5 MB and more. */
const MAX_BYTES = 5 * 1024 * 1024 - 1;
/** What a picture should weigh at most: quick to open on a phone, and cheap to keep. */
export const TARGET_BYTES = 300 * 1024;
/**
 * The longer side in pixels and the quality, from best to lightest. More
 * compression comes before fewer pixels, which keeps the words of a screenshot readable.
 */
export const STEPS = [
	{ side: 1920, quality: 0.85 },
	{ side: 1920, quality: 0.7 },
	{ side: 1920, quality: 0.5 },
	{ side: 1600, quality: 0.6 },
	{ side: 1280, quality: 0.6 },
	{ side: 1280, quality: 0.45 },
] as const;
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
export function fitSize(width: number, height: number, max: number): { width: number; height: number } {
	const scale = Math.min(1, max / Math.max(width, height));

	return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The first try that is light enough, or else the lightest of all. */
export async function lightest(draw: (side: number, quality: number) => Promise<Blob>, target = TARGET_BYTES): Promise<Blob> {
	let best: Blob | null = null;
	for (const { side, quality } of STEPS) {
		const blob = await draw(side, quality);
		if (!best || blob.size < best.size) best = blob;
		if (best.size <= target) break;
	}

	return best as Blob;
}

/** Draws the picture in this size. WebP, or JPEG where the browser cannot write WebP. */
async function drawn(bitmap: ImageBitmap, side: number, quality: number): Promise<Blob> {
	const canvas = document.createElement('canvas');
	Object.assign(canvas, fitSize(bitmap.width, bitmap.height, side));
	const context = canvas.getContext('2d');
	if (!context) throw new Error('No canvas');
	context.imageSmoothingQuality = 'high';
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	const as = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
	// Safari gives a PNG instead of WebP: good for a simple picture, heavy for a photo.
	const first = await as('image/webp');
	if (first && (first.type === 'image/webp' || first.size <= TARGET_BYTES)) return first;
	// JPEG has no transparency, and would show it black.
	context.globalCompositeOperation = 'destination-over';
	context.fillStyle = '#fff';
	context.fillRect(0, 0, canvas.width, canvas.height);
	const blob = await as('image/jpeg');
	if (!blob) throw new Error('The picture could not be drawn');

	return blob;
}

/** Lighter, and drawn anew, which also leaves out where a photo was taken. A GIF stays as it is, or it would stop moving. */
export async function prepare(file: File): Promise<Blob> {
	if (file.type === 'image/gif') return file;
	const bitmap = await createImageBitmap(file);
	try {
		return await lightest((side, quality) => drawn(bitmap, side, quality));
	} finally {
		bitmap.close();
	}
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
