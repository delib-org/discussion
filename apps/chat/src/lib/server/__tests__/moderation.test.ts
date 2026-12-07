import { beforeEach, describe, expect, it, vi } from 'vitest';

const { writes } = vi.hoisted(() => ({ writes: [] as { collection: string; id: string; data: Record<string, unknown> }[] }));

vi.mock('firebase-admin/firestore', () => ({
	FieldValue: {
		arrayUnion: (v: string) => ({ arrayUnion: v }),
		arrayRemove: (v: string) => ({ arrayRemove: v }),
	},
}));

vi.mock('../firebaseAdmin', () => ({
	adminDb: {
		collection: (collection: string) => ({
			doc: (id = 'auto-id') => ({
				id,
				set: async (data: Record<string, unknown>) => {
					writes.push({ collection, id, data });
				},
				get: async () => ({ data: () => ({ blockedUserIds: ['a', 7, 'b'] }) }),
			}),
		}),
	},
}));

vi.mock('../conversation', () => ({
	getStatement: vi.fn(async (id: string) =>
		id === 'missing'
			? null
			: { statementId: id, parentId: 'p1', creatorId: 'author', statement: 'bad words' },
	),
}));

import { getBlockedUserIds, reportStatement, setBlocked } from '../moderation';
import { isReportReason } from '$lib/moderation';

const USER = { uid: 'me', displayName: 'Me', email: null, photoURL: null };

beforeEach(() => {
	writes.length = 0;
});

describe('moderation', () => {
	it('stores a report with a snapshot of the message', async () => {
		const id = await reportStatement(USER, 's1', 'harassment', 'x'.repeat(600));
		expect(id).toBe('auto-id');
		const report = writes[0];
		expect(report.collection).toBe('chatReports');
		expect(report.data).toMatchObject({
			reason: 'harassment',
			reporterId: 'me',
			statementId: 's1',
			parentId: 'p1',
			reportedUserId: 'author',
			statementText: 'bad words',
			status: 'open',
		});
		expect((report.data.note as string).length).toBe(500);
	});

	it('refuses reports on missing messages', async () => {
		await expect(reportStatement(USER, 'missing', 'spam')).rejects.toThrow('Message not found');
	});

	it('blocks and unblocks on the user profile', async () => {
		await setBlocked(USER, 'other', true);
		await setBlocked(USER, 'other', false);
		expect(writes[0]).toMatchObject({ collection: 'usersV2', id: 'me', data: { blockedUserIds: { arrayUnion: 'other' } } });
		expect(writes[1].data).toEqual({ blockedUserIds: { arrayRemove: 'other' } });
	});

	it('cannot block yourself', async () => {
		await expect(setBlocked(USER, 'me', true)).rejects.toThrow('Invalid user');
	});

	it('reads only string ids', async () => {
		expect(await getBlockedUserIds('me')).toEqual(['a', 'b']);
	});

	it('validates reasons', () => {
		expect(isReportReason('spam')).toBe(true);
		expect(isReportReason('rude')).toBe(false);
	});
});
