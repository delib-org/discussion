import { beforeEach, describe, expect, it, vi } from 'vitest';

type Doc = Record<string, unknown>;

const { store, authCalls } = vi.hoisted(() => ({
	store: new Map<string, Map<string, Doc>>(),
	authCalls: { revoked: [] as string[], deleted: [] as string[], deleteError: null as null | { code: string } },
}));

function col(name: string): Map<string, Doc> {
	if (!store.has(name)) store.set(name, new Map());

	return store.get(name) as Map<string, Doc>;
}

interface FakeRef {
	collection: string;
	id: string;
	delete: () => Promise<void>;
}

function ref(collection: string, id: string): FakeRef {
	return {
		collection,
		id,
		delete: async () => {
			col(collection).delete(id);
		},
	};
}

function query(collection: string, field: string, value: unknown, after?: string, max = Infinity) {
	return {
		startAfter: (snap: { id: string }) => query(collection, field, value, snap.id, max),
		limit: (n: number) => query(collection, field, value, after, n),
		get: async () => {
			const ids = [...col(collection).keys()].sort();
			const start = after ? ids.indexOf(after) + 1 : 0;
			const docs = ids
				.slice(start)
				.filter((id) => col(collection).get(id)?.[field] === value)
				.slice(0, max)
				.map((id) => ({ id, ref: ref(collection, id), data: () => col(collection).get(id) as Doc }));

			return { empty: docs.length === 0, size: docs.length, docs };
		},
	};
}

vi.mock('../firebaseAdmin', () => ({
	adminDb: {
		collection: (name: string) => ({
			where: (field: string, _op: string, value: unknown) => query(name, field, value),
			doc: (id: string) => ref(name, id),
		}),
		batch: () => {
			const ops: (() => void)[] = [];

			return {
				delete: (r: FakeRef) => ops.push(() => col(r.collection).delete(r.id)),
				update: (r: FakeRef, data: Doc) =>
					ops.push(() => col(r.collection).set(r.id, { ...col(r.collection).get(r.id), ...data })),
				commit: async () => ops.forEach((op) => op()),
			};
		},
	},
	adminAuth: {
		revokeRefreshTokens: async (uid: string) => {
			authCalls.revoked.push(uid);
		},
		deleteUser: async (uid: string) => {
			if (authCalls.deleteError) throw authCalls.deleteError;
			authCalls.deleted.push(uid);
		},
	},
}));

import { DELETED_USER_NAME, deleteAccount } from '../accountDeletion';

const ME = 'u1';
const person = { uid: ME, displayName: 'Tal', email: 'tal@example.com', photoURL: 'https://x/p.png' };

beforeEach(() => {
	store.clear();
	authCalls.revoked = [];
	authCalls.deleted = [];
	authCalls.deleteError = null;

	col('statements').set('s1', { creatorId: ME, creator: person, statement: 'mine' });
	col('statements').set('s2', { creatorId: 'other', creator: { uid: 'other', displayName: 'Dana' }, statement: 'theirs' });
	col('evaluations').set('e1', { evaluatorId: ME, evaluator: person, evaluation: 1 });
	col('pushNotifications').set('tokA', { userId: ME });
	col('pushNotifications').set('tokB', { userId: 'other' });
	col('statementsSubscribe').set('sub1', { userId: ME });
	col('inAppNotifications').set('n1', { userId: ME });
	col('notificationSettings').set(ME, { muted: false });
	col('usersV2').set(ME, { defaultLanguage: 'he' });
});

describe('deleteAccount', () => {
	it('keeps messages but removes the name, email and photo', async () => {
		await deleteAccount(ME);

		const mine = col('statements').get('s1') as Doc;
		expect(mine.statement).toBe('mine');
		expect(mine.creator).toMatchObject({ uid: ME, displayName: DELETED_USER_NAME, email: null, photoURL: null });
		expect(col('statements').get('s2')?.creator).toMatchObject({ displayName: 'Dana' });
		expect(col('evaluations').get('e1')?.evaluator).toMatchObject({ displayName: DELETED_USER_NAME });
		expect(col('evaluations').get('e1')?.evaluation).toBe(1);
	});

	it('deletes personal records and the auth user, and nobody else’s', async () => {
		const report = await deleteAccount(ME);

		expect(col('pushNotifications').has('tokA')).toBe(false);
		expect(col('pushNotifications').has('tokB')).toBe(true);
		expect(col('statementsSubscribe').size).toBe(0);
		expect(col('inAppNotifications').size).toBe(0);
		expect(col('notificationSettings').has(ME)).toBe(false);
		expect(col('usersV2').has(ME)).toBe(false);
		expect(authCalls.revoked).toEqual([ME]);
		expect(authCalls.deleted).toEqual([ME]);
		expect(report).toEqual({
			statementsAnonymized: 1,
			evaluationsAnonymized: 1,
			pushTokensDeleted: 1,
			subscriptionsDeleted: 1,
			notificationsDeleted: 1,
		});
	});

	it('pages through many messages', async () => {
		for (let i = 0; i < 950; i++) {
			col('statements').set(`m${String(i).padStart(4, '0')}`, { creatorId: ME, creator: person });
		}
		const report = await deleteAccount(ME);
		expect(report.statementsAnonymized).toBe(951);
		const leftNamed = [...col('statements').values()].filter(
			(d) => d.creatorId === ME && (d.creator as Doc).displayName !== DELETED_USER_NAME,
		);
		expect(leftNamed).toHaveLength(0);
	});

	it('is safe to run again (already anonymized, auth user gone)', async () => {
		await deleteAccount(ME);
		authCalls.deleteError = { code: 'auth/user-not-found' };
		const again = await deleteAccount(ME);
		expect(again.statementsAnonymized).toBe(0);
		expect(again.evaluationsAnonymized).toBe(0);
	});

	it('surfaces other auth failures', async () => {
		authCalls.deleteError = { code: 'auth/internal-error' };
		await expect(deleteAccount(ME)).rejects.toMatchObject({ code: 'auth/internal-error' });
	});

	it('refuses an empty uid', async () => {
		await expect(deleteAccount('')).rejects.toThrow('missing uid');
	});
});
