import { beforeEach, describe, expect, it, vi } from 'vitest';

type Written = { collection: string; id: string; data: Record<string, unknown> };

const { written, updated, tokens, deleted, roles } = vi.hoisted(() => ({
	roles: {} as Record<string, string>,
	written: [] as Written[],
	updated: [] as unknown[],
	tokens: {} as Record<string, { userId: string }>,
	deleted: [] as string[],
}));

vi.mock('firebase-admin/firestore', () => ({
	FieldValue: {
		arrayUnion: (value: string) => ({ arrayUnion: value }),
		arrayRemove: (value: string) => ({ arrayRemove: value }),
	},
}));

vi.mock('../firebaseAdmin', () => ({
	adminDb: {
		runTransaction: async (run: (tx: unknown) => Promise<void>) =>
			run({
				get: async (ref: { id: string }) => ({ data: () => (roles[ref.id] ? { role: roles[ref.id] } : undefined) }),
				set: (ref: { set: (data: unknown) => void }, data: unknown) => ref.set(data),
			}),
		collection: (collection: string) => ({
			doc: (id: string) => ({
				id,
				set: async (data: Record<string, unknown>) => {
					written.push({ collection, id, data });
				},
				update: async (data: unknown) => {
					updated.push(data);
				},
				get: async () => ({ exists: id in tokens, data: () => tokens[id] }),
				delete: async () => {
					deleted.push(id);
				},
			}),
			where: () => {
				throw new Error('registration must not query subscriptions');
			},
		}),
		batch: () => {
			throw new Error('registration must not batch-write subscriptions');
		},
	},
}));

vi.mock('../questionAccess', () => ({
	// Ids starting with "closed-" stand for what this person may not read, or a group.
	readableStatement: vi.fn(async (statementId: string) => {
		if (statementId.startsWith('closed-')) throw new Error('refused');

		return {
			statementId,
			statement: 'A question',
			statementType: 'question',
			creatorId: 'owner',
			creator: { uid: 'owner', displayName: 'Owner' },
			parentId: 'top',
			lastUpdate: 1,
			createdAt: 1,
		};
	}),
}));

import {
	followQuestion,
	registerToken,
	setQuestionFrequency,
	unfollowQuestion,
	unregisterToken,
} from '../pushActions';

const USER = { uid: 'u1', displayName: 'User', email: null, photoURL: null };
const SUBS = 'statementsSubscribe';
const PUSH = 'pushNotifications';

const writesTo = (collection: string): Written[] =>
	written.filter((write) => write.collection === collection);

describe('pushActions: a token is delivered from pushNotifications only', () => {
	beforeEach(() => {
		written.length = 0;
		updated.length = 0;
	});

	it('registers the device without touching any subscription', async () => {
		await registerToken(USER as never, 'device-1');

		expect(writesTo(PUSH)).toMatchObject([{ id: 'device-1', data: { userId: 'u1' } }]);
		expect(writesTo(SUBS)).toHaveLength(0);
		expect(updated).toHaveLength(0);
	});

	it('follows a question: the device is registered and push is on, with no token on the doc', async () => {
		await followQuestion(USER as never, 's1', 'device-1');

		expect(writesTo(PUSH)).toMatchObject([
			{ id: 'device-1', data: { token: 'device-1', userId: 'u1' } },
		]);
		const [subscription] = writesTo(SUBS);
		expect(subscription.data.getPushNotification).toBe(true);
		expect(subscription.data.userId).toBe('u1');
		expect(subscription.data).not.toHaveProperty('tokens');
		expect(subscription.data).not.toHaveProperty('lastTokenUpdate');
	});

	it('sets instant frequency: the device is registered and push is on, with no token on the doc', async () => {
		await setQuestionFrequency(USER as never, 's1', 'instant', 'device-1');

		expect(writesTo(PUSH)).toMatchObject([{ id: 'device-1', data: { userId: 'u1' } }]);
		const [subscription] = writesTo(SUBS);
		expect(subscription.data.getPushNotification).toBe(true);
		expect(subscription.data).not.toHaveProperty('tokens');
		expect(subscription.data).not.toHaveProperty('lastTokenUpdate');
	});

	it('leaves push alone for a frequency with no token', async () => {
		await setQuestionFrequency(USER as never, 's1', 'daily');

		const [subscription] = writesTo(SUBS);
		expect(subscription.data).not.toHaveProperty('getPushNotification');
		expect(subscription.data).not.toHaveProperty('tokens');
	});

	it('unfollow turns push off and only removes the device from the old list', async () => {
		await unfollowQuestion(USER as never, 's1', 'device-1');

		const [subscription] = writesTo(SUBS);
		expect(subscription.data.getPushNotification).toBe(false);
		expect(subscription.data.tokens).toEqual({ arrayRemove: 'device-1' });
	});

	it('refuses to follow a group: following would make the person a member without approval', async () => {
		await expect(followQuestion(USER as never, 'closed-1', 'device-1')).rejects.toThrow();
		await expect(setQuestionFrequency(USER as never, 'closed-1', 'daily')).rejects.toThrow();
		expect(writesTo(SUBS)).toHaveLength(0);
	});
});

describe('unregisterToken (signing out)', () => {
	beforeEach(() => {
		deleted.length = 0;
		for (const id of Object.keys(tokens)) delete tokens[id];
		tokens['my-phone'] = { userId: 'u1' };
		tokens['their-phone'] = { userId: 'someone-else' };
	});

	it("forgets this user's device", async () => {
		await unregisterToken(USER, 'my-phone');
		expect(deleted).toEqual(['my-phone']);
	});

	it("never removes another person's device", async () => {
		await unregisterToken(USER, 'their-phone');
		await unregisterToken(USER, 'unknown-phone');
		expect(deleted).toEqual([]);
	});
});

describe('pushActions: following never changes a role', () => {
	const follows = [
		['followQuestion', () => followQuestion(USER as never, 's1', 'device-1')],
		['setQuestionFrequency', () => setQuestionFrequency(USER as never, 's1', 'daily')],
	] as const;

	beforeEach(() => {
		written.length = 0;
		for (const id of Object.keys(roles)) delete roles[id];
	});

	it.each(follows)('%s makes someone new a member', async (_name, follow) => {
		await follow();
		expect(writesTo(SUBS)[0].data.role).toBe('member');
	});

	it.each(follows)('%s brings back someone who had unsubscribed', async (_name, follow) => {
		roles['u1--s1'] = 'unsubscribed';
		await follow();
		expect(writesTo(SUBS)[0].data.role).toBe('member');
	});

	it.each(follows)('%s keeps an admin an admin', async (_name, follow) => {
		roles['u1--s1'] = 'admin';
		await follow();
		expect(writesTo(SUBS)[0].data.role).toBe('admin');
	});

	it.each(follows)('%s does not undo a ban', async (_name, follow) => {
		roles['u1--s1'] = 'banned';
		await expect(follow()).rejects.toMatchObject({ status: 403 });
		expect(writesTo(SUBS)).toHaveLength(0);
	});
});
