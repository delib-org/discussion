import { describe, expect, it } from 'vitest';
import { MAX_ATTACHMENTS, attachmentsIn } from '../attachments';
import { fitSize, pastedPictures } from '../pastePicture';
import { MAX_PICTURES, PICTURE_SIGN, isPicture, joinPictures, splitPictures, textToSend, wordsOf } from '../pictures';
import { putBack } from '$lib/groups/pending';
import { descriptionOf, splitMessage } from '$lib/groups/messageText';

const at = (name: string) =>
	`https://firebasestorage.googleapis.com/v0/b/freedi-test.firebasestorage.app/o/statements%2Fgroup1%2Fchat%2F${name}?alt=media&token=1b2c-3d`;
const A = at('a.webp');
const B = at('b.png');

describe('pictures', () => {
	it('knows only pictures that were pasted in the chat', () => {
		expect(isPicture(A)).toBe(true);
		expect(isPicture('https://example.com/a.png')).toBe(false);
		expect(isPicture(`https://evil.com/?${A}`)).toBe(false);
		expect(isPicture(A.replace('%2Fchat%2F', '%2Fother%2F'))).toBe(false);
		expect(isPicture(at('a.svg'))).toBe(false);
	});

	it('takes the pictures off the end and leaves the words exactly as typed', () => {
		for (const words of ['hello', 'two\nlines', 'a space ', 'a new line\n', '']) {
			expect(splitPictures(joinPictures(words, [A, B]))).toEqual({ words, pictures: [A, B] });
		}
		expect(splitPictures('no picture')).toEqual({ words: 'no picture', pictures: [] });
	});

	it('gives a message of pictures alone a first line, and hides it again', () => {
		expect(textToSend(A)).toBe(`${PICTURE_SIGN}\n${A}`);
		expect(textToSend(joinPictures('look', [A]))).toBe(`look\n${A}`);
		expect(textToSend('hello')).toBe('hello');
		expect(splitPictures(textToSend(A))).toEqual({ words: '', pictures: [A] });
		expect(splitPictures(PICTURE_SIGN).words).toBe(PICTURE_SIGN);
	});

	it('comes back whole from the way messages are stored', () => {
		const { title, paragraphs } = splitMessage(textToSend(joinPictures('look\nhere', [A, B])));
		expect(title).toBe('look');
		expect(wordsOf({ statement: title, description: descriptionOf(paragraphs) })).toBe('look\nhere');
	});

	it('keeps the pictures at the end when an unsent message goes back in the box', () => {
		expect(putBack(textToSend(joinPictures('first', [A])), joinPictures('later', [B]))).toBe(`first\nlater\n${A}\n${B}`);
		expect(putBack(textToSend(A), '')).toBe(A);
	});

	it('shows no address in notifications', () => {
		const { title, paragraphs } = splitMessage(textToSend(A));
		expect(wordsOf({ statement: title, description: descriptionOf(paragraphs) })).toBe(PICTURE_SIGN);
		expect(wordsOf({ statement: 'hello' })).toBe('hello');
	});

	it('is shown as a picture under the message', () => {
		expect(attachmentsIn(joinPictures('look', [A]))).toEqual([{ type: 'image', url: A }]);
	});

	it('is shown also under a message with many links, since its address is hidden', () => {
		const links = Array.from({ length: MAX_ATTACHMENTS }, (_, i) => `https://x.com/${i}.png`).join(' ');
		expect(attachmentsIn(joinPictures(links, [A])).at(-1)).toEqual({ type: 'image', url: A });
	});

	it('hides no more addresses than pictures can be sent', () => {
		const many = Array.from({ length: MAX_PICTURES + 1 }, (_, i) => at(`${i}.png`));
		expect(splitPictures(joinPictures('', many))).toEqual({ words: many[0], pictures: many.slice(1) });
	});
});

describe('pasting', () => {
	const clipboard = (text: string, types: string[]) => ({
		getData: () => text,
		files: types.map((type) => new File(['x'], 'x', { type })) as unknown as FileList,
	});

	it('takes pictures, and nothing else', () => {
		expect(pastedPictures(clipboard('', ['image/png', 'application/pdf']))).toHaveLength(1);
		expect(pastedPictures(null)).toEqual([]);
	});

	it('leaves text to the box, also when a picture of it comes along', () => {
		expect(pastedPictures(clipboard('A1\tB1', ['image/png']))).toEqual([]);
	});

	it('makes a large picture smaller and keeps its shape', () => {
		expect(fitSize(3840, 2160)).toEqual({ width: 1920, height: 1080 });
		expect(fitSize(100, 50)).toEqual({ width: 100, height: 50 });
		expect(fitSize(9000, 1)).toEqual({ width: 1920, height: 1 });
	});
});
