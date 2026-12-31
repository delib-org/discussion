/**
 * Pictures pasted into a message. The picture is a file in Storage, and the
 * message ends with its address, on a line of its own. So every screen and
 * every Freedi product can already read it; these only keep the long address
 * out of sight.
 */
import { fullText } from '$lib/groups/messageText';
import type { Statement } from '@freedi/shared-types';

/** Stands for a picture where only words fit: lists, quotes, notifications. */
export const PICTURE_SIGN = '📷';
export const MAX_PICTURES = 4;

const FILE = String.raw`/v0/b/[\w.-]+/o/statements%2F[\w-]+%2Fchat%2F[\w-]+\.(?:webp|png|jpg|gif)\?alt=media&token=[\w-]+`;
// The local Storage emulator has an http address, which only a developer's own computer may show.
const HOST = import.meta.env.DEV
	? String.raw`(?:https://firebasestorage\.googleapis\.com|http://127\.0\.0\.1:9199)`
	: String.raw`https://firebasestorage\.googleapis\.com`;
const PICTURE = new RegExp(`^${HOST}${FILE}$`);

/** Where a pasted picture of this group is kept. Freedi's Storage rules let any signed-in person add one there. */
export function picturePath(groupId: string, name: string): string {
	return `statements/${groupId}/chat/${name}`;
}

export function isPicture(address: string): boolean {
	return PICTURE.test(address);
}

/** Where the file of a picture is, when it is one of this group. */
export function picturePathOf(address: string, groupId: string): string | null {
	if (!isPicture(address)) return null;
	const path = decodeURIComponent(new URL(address).pathname.split('/o/')[1]);

	return path.startsWith(picturePath(groupId, '')) ? path : null;
}

export interface SplitMessage {
	/** What was written, exactly as typed. */
	words: string;
	/** The addresses of the pictures under it. */
	pictures: string[];
}

export function splitPictures(text: string): SplitMessage {
	const pictures: string[] = [];
	let words = text;
	while (words && pictures.length < MAX_PICTURES) {
		const lineStart = words.lastIndexOf('\n') + 1;
		const line = words.slice(lineStart);
		if (!isPicture(line)) break;
		pictures.unshift(line);
		words = words.slice(0, Math.max(0, lineStart - 1));
	}

	return { words: pictures.length > 0 && words.trim() === PICTURE_SIGN ? '' : words, pictures };
}

export function joinPictures(words: string, pictures: string[]): string {
	return [...(words ? [words] : []), ...pictures].join('\n');
}

/** The text to send: a message of pictures alone gets a first line that lists and notifications can show. */
export function textToSend(text: string): string {
	const { words, pictures } = splitPictures(text);

	return pictures.length > 0 && !words.trim() ? joinPictures(PICTURE_SIGN, pictures) : text;
}

/** A message in words only, for notifications and search. */
export function wordsOf(message: Partial<Pick<Statement, 'statement' | 'description'>>): string {
	const { words, pictures } = splitPictures(fullText(message));

	return words || (pictures.length > 0 ? PICTURE_SIGN : '');
}
