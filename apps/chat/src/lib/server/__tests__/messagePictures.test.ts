import { beforeEach, describe, expect, it, vi } from 'vitest';

const { files } = vi.hoisted(() => ({ files: new Map<string, { uploadedBy?: string }>() }));
vi.mock('../firebaseAdmin', () => ({
	adminBucket: () => ({
		file: (path: string) => ({
			getMetadata: async () => {
				if (path.endsWith('broken.png')) throw new Error('offline');
				if (!files.has(path)) throw Object.assign(new Error('No such object'), { code: 404 });

				return [{ metadata: files.get(path) }];
			},
			delete: async () => void files.delete(path),
		}),
	}),
}));

import { deletePictures } from '../messagePictures';

const at = (name: string, group = 'g1') =>
	`https://firebasestorage.googleapis.com/v0/b/b.appspot.com/o/statements%2F${group}%2Fchat%2F${name}?alt=media&token=t`;

describe('deletePictures', () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});

	beforeEach(() => {
		log.mockClear();
		files.clear();
		files.set('statements/g1/chat/mine.webp', { uploadedBy: 'me' });
		files.set('statements/g1/chat/theirs.webp', { uploadedBy: 'other' });
		files.set('statements/g1/chat/unknown.webp', {});
		files.set('statements/g2/chat/mine.webp', { uploadedBy: 'me' });
	});

	it('deletes my picture', async () => {
		await deletePictures('me', 'g1', [at('mine.webp')]);
		expect(files.has('statements/g1/chat/mine.webp')).toBe(false);
	});

	it('leaves the picture of somebody else, whose address I put in my message', async () => {
		await deletePictures('me', 'g1', [at('theirs.webp'), at('unknown.webp')]);
		expect(files.size).toBe(4);
	});

	it('leaves pictures of another group, and links that are no pictures of ours', async () => {
		await deletePictures('me', 'g1', [at('mine.webp', 'g2'), 'https://example.com/a.png']);
		expect(files.size).toBe(4);
	});

	it('goes on when one is gone or fails, and logs only the failure', async () => {
		await deletePictures('me', 'g1', [at('gone.webp'), at('broken.png'), at('mine.webp')]);
		expect(files.has('statements/g1/chat/mine.webp')).toBe(false);
		expect(log).toHaveBeenCalledTimes(1);
	});
});
