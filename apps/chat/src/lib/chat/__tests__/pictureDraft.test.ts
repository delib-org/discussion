import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PictureTooLarge, uploadPicture } from '../pastePicture';
import { PictureDraft } from '../pictureDraft.svelte';
import { MAX_PICTURES } from '../pictures';

vi.mock('../pastePicture', async (original) => ({ ...(await original<typeof import('../pastePicture')>()), uploadPicture: vi.fn() }));

const picture = () => new File(['x'], 'x.png', { type: 'image/png' });

describe('PictureDraft', () => {
	const added: string[] = [];
	let count = 0;
	const newDraft = () => new PictureDraft({ groupId: () => 'group1', count: () => count, addAddress: (a) => added.push(a) });

	beforeEach(() => {
		added.length = 0;
		count = 0;
		vi.mocked(uploadPicture).mockReset().mockResolvedValue('address');
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it('shows a picture while it is on its way, then hands over its address', async () => {
		const draft = newDraft();
		draft.add([picture()]);
		expect(draft.uploads).toHaveLength(1);
		await vi.waitFor(() => expect(draft.uploads).toHaveLength(0));
		expect(added).toEqual(['address']);
		expect(uploadPicture).toHaveBeenCalledWith('group1', expect.any(File));
	});

	it('drops a picture that was taken out, or whose message is gone, while on its way', async () => {
		const draft = newDraft();
		draft.add([picture(), picture()]);
		draft.remove(draft.uploads[0].id);
		draft.reset();
		await new Promise((done) => setTimeout(done));
		expect(added).toEqual([]);
	});

	it('takes only as many as fit in one message, and says so', () => {
		count = MAX_PICTURES - 1;
		const draft = newDraft();
		draft.add([picture(), picture()]);
		expect(draft.uploads).toHaveLength(1);
		expect(draft.problem).toBe('too-many');
	});

	it('takes the pictures among dropped files, and says that the rest was left out', async () => {
		const draft = newDraft();
		draft.drop([picture(), new File(['x'], 'x.pdf', { type: 'application/pdf' })]);
		expect(draft.uploads).toHaveLength(1);
		expect(draft.problem).toBe('not-a-picture');
		await vi.waitFor(() => expect(added).toEqual(['address']));
		draft.drop([picture()]);
		expect(draft.problem).toBeNull();
	});

	it.each([
		['failed', new Error('offline')],
		['too-large', new PictureTooLarge()],
	])('says when a picture could not be added: %s', async (problem, error) => {
		vi.mocked(uploadPicture).mockRejectedValue(error);
		const draft = newDraft();
		draft.add([picture()]);
		await vi.waitFor(() => expect(draft.problem).toBe(problem));
		expect(draft.uploads).toHaveLength(0);
		expect(added).toEqual([]);
	});
});
