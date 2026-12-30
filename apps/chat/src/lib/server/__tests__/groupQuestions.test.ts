import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const { db, env } = vi.hoisted(() => ({ db: new Map<string, Row>(), env: { CHAT_WITHOUT_FUNCTIONS: 'true' } }));

vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('firebase-admin/firestore', () => ({
	FieldValue: { increment: (by: number) => ({ by }), delete: () => undefined },
	FieldPath: class {},
	Timestamp: { fromMillis: (ms: number) => ms },
}));
vi.mock('../groupPush', () => ({
	pushGroupMessage: vi.fn(async () => {}),
	pushTo: vi.fn(async () => {}),
	settingsOf: async () => new Map([['quiet', { muted: true }]]),
	othersIn: async (groupId: string, uid: string) =>
		[...db.values()].filter((row) => row.statementId === groupId && row.userId && row.userId !== uid),
}));
/** Reads see what was there before, writes land together at the end, and a throw writes nothing. */
vi.mock('../firebaseAdmin', () => {
	type Ref = { path: string };
	const at = (row: unknown, field: string) => field.split('.').reduce<unknown>((o, key) => (o as Row | undefined)?.[key], row);
	const snap = (path: string) => ({ exists: db.has(path), id: path.split('/')[1], data: () => db.get(path) });
	const refOf = (path: string) => ({ path, id: path.split('/')[1], get: async () => snap(path), update: async (row: Row) => update(path, row) });
	const update = (path: string, changes: Row) => {
		if (!db.has(path)) throw new Error(`NOT_FOUND ${path}`);
		const row = structuredClone(db.get(path) as Row);
		for (const [field, value] of Object.entries(changes)) {
			const keys = field.split('.');
			const last = keys.pop() as string;
			const holder = keys.reduce<Row>((o, key) => (o[key] ??= {}) as Row, row);
			const by = (value as { by?: number } | null)?.by;
			holder[last] = by === undefined ? value : ((holder[last] as number) ?? 0) + by;
		}
		db.set(path, row);
	};
	const query = (name: string, filters: [string, unknown][]) => ({
		where: (field: string, _op: string, value: unknown) => query(name, [...filters, [field, value]]),
		limit: () => query(name, filters),
		get: async () => {
			const docs = [...db.keys()].filter((p) => p.startsWith(`${name}/`) && filters.every(([f, v]) => at(db.get(p), f) === v)).map(snap);

			return { docs, empty: docs.length === 0 };
		},
	});
	const writer = (writes: (() => void)[]) => ({
		create: ({ path }: Ref, row: Row) => writes.push(() => db.set(path, row)),
		set: ({ path }: Ref, row: Row) => writes.push(() => db.set(path, row)),
		update: ({ path }: Ref, row: Row) => writes.push(() => update(path, row)),
		delete: ({ path }: Ref) => writes.push(() => db.delete(path)),
	});

	return {
		adminDb: {
			collection: (name: string) => ({ ...query(name, []), doc: (id: string) => refOf(`${name}/${id}`) }),
			getAll: async (...refs: Ref[]) => refs.map(({ path }) => snap(path)),
			batch: () => {
				const writes: (() => void)[] = [];

				return { ...writer(writes), commit: async () => writes.forEach((run) => run()) };
			},
			runTransaction: async (run: (tx: unknown) => Promise<unknown>) => {
				const writes: (() => void)[] = [];
				const get = (from: { get: () => Promise<unknown> }) => {
					if (writes.length > 0) throw new Error('Firestore transactions require all reads before writes');

					return from.get();
				};
				const result = await run({ ...writer(writes), get });
				writes.forEach((write) => write());

				return result;
			},
		},
	};
});

import type { Rating } from '$lib/groups/questions';
import { askQuestion, decide, editSolution, rateSolution, reopen, suggestSolution } from '../groupQuestions';
import { groupScreenOf } from '../groups';

const user = (uid: string) => ({ uid, displayName: uid, email: `${uid}@example.com`, photoURL: null });
const setRole = (uid: string, id: string, role: string) => db.set(`statementsSubscribe/${uid}--${id}`, { userId: uid, statementId: id, role });
const doc = (id: string) => db.get(`statements/${id}`) as Row & { evaluation: Row };
const rate = (uid: string, id: string, rating: Rating) => rateSolution(user(uid), 'g', q, id, rating);
const suggest = (uid: string, text: string) => suggestSolution(user(uid), 'g', q, text);
let q: string;

beforeEach(async () => {
	db.clear();
	env.CHAT_WITHOUT_FUNCTIONS = 'true';
	for (const [id, parentId] of [['c', 'top'], ['g', 'c'], ['other', 'c']])
		db.set(`statements/${id}`, { statementId: id, parentId, topParentId: 'c', statement: id, creatorId: 'chief', statementType: 'group', accessScope: 'c' });
	setRole('chief', 'c', 'admin');
	setRole('boss', 'g', 'admin');
	for (const uid of ['dana', 'noa', 'quiet']) setRole(uid, 'g', 'member');
	for (const uid of ['boss', 'dana', 'noa', 'quiet', 'outsider']) setRole(uid, 'c', 'member');
	({ questionId: q } = await askQuestion(user('dana'), 'g', 'How do we\nimprove the garden?'));
});

describe('asking', () => {
	it('stores a question in the group, unread for the others and not for me', () => {
		expect(doc(q)).toMatchObject({ statementType: 'question', parentId: 'g', statement: 'How do we improve the garden?', accessScope: 'c', chatSolutions: 0 });
		expect(doc('g')).toMatchObject({ descendantMessageCount: 1 });
		expect(db.get('statementsSubscribe/dana--g')).toMatchObject({ seenMessageCount: 1 });
	});

	it('refuses outsiders, empty and long questions', async () => {
		await expect(askQuestion(user('outsider'), 'g', 'Hi?')).rejects.toMatchObject({ status: 403 });
		await expect(askQuestion(user('dana'), 'g', ' \n ')).rejects.toMatchObject({ status: 400 });
		await expect(askQuestion(user('dana'), 'g', 'x'.repeat(201))).rejects.toMatchObject({ status: 400 });
	});

	it('counts as a message in slow mode', async () => {
		db.set('statements/g', { ...doc('g'), chatSlowMode: 60 });
		await askQuestion(user('noa'), 'g', 'One?');
		await expect(askQuestion(user('noa'), 'g', 'Two?')).rejects.toMatchObject({ status: 429 });
	});
});

describe('solutions', () => {
	it('stay under the question and do not make the group unread', async () => {
		const id = await suggest('noa', 'Plant trees');
		expect(doc(id)).toMatchObject({ statementType: 'option', parentId: q, parents: [q], accessScope: 'c' });
		expect(doc(q).chatSolutions).toBe(1);
		expect(doc('g').descendantMessageCount).toBe(1);
		expect(await groupScreenOf(id)).toBe(`/g/g/q/${q}`);
		expect(await groupScreenOf(q)).toBe(`/g/g/q/${q}`);
	});

	it('are refused for a question of another group', async () => {
		setRole('dana', 'other', 'member');
		await expect(suggestSolution(user('dana'), 'other', q, 'Trees')).rejects.toMatchObject({ status: 404 });
	});

	it('are changed only by their writer, and keep their ratings', async () => {
		const id = await suggest('noa', 'Plant trees');
		await rate('dana', id, 1);
		await expect(editSolution(user('dana'), 'g', q, id, 'Mine now')).rejects.toMatchObject({ status: 403 });
		await expect(editSolution(user('boss'), 'g', q, id, 'Mine now')).rejects.toMatchObject({ status: 403 });
		await editSolution(user('noa'), 'g', q, id, 'Plant many trees');
		expect(doc(id)).toMatchObject({ statement: 'Plant many trees', editedAt: expect.any(Number), evaluation: { numberOfEvaluators: 1 } });
	});
});

describe('rating', () => {
	it('counts each person once for the question, and 0 as a rating', async () => {
		const [a, b] = [await suggest('noa', 'Trees'), await suggest('noa', 'Benches')];
		await rate('dana', a, 0);
		await rate('dana', b, 1);
		await rate('boss', a, -0.5);
		expect(doc(q).chatRaters).toBe(2);
		expect(doc(a).evaluation).toMatchObject({ numberOfEvaluators: 2, numberOfProEvaluators: 0, numberOfConEvaluators: 1, sumEvaluations: -0.5 });
	});

	it('replaces an earlier rating, and does nothing when it arrives twice', async () => {
		const id = await suggest('noa', 'Trees');
		await rate('dana', id, -1);
		await rate('dana', id, 1);
		await rate('dana', id, 1);
		expect(doc(id).evaluation).toMatchObject({ numberOfEvaluators: 1, numberOfProEvaluators: 1, numberOfConEvaluators: 0, sumEvaluations: 1, sumSquaredEvaluations: 1 });
		expect(doc(q).chatRaters).toBe(1);
		expect(doc(id).consensus).toBe(doc(id).evaluation.agreement);
	});

	it('leaves the scores to Freedi’s functions where there are some', async () => {
		env.CHAT_WITHOUT_FUNCTIONS = 'false';
		const id = await suggest('noa', 'Trees');
		await rate('dana', id, 1);
		expect(doc(id).evaluation?.numberOfEvaluators ?? 0).toBe(0);
		expect(db.get(`evaluations/dana--${id}`)).toMatchObject({ evaluation: 1, parentId: q });
		expect(doc(q).chatRaters).toBe(1);
	});

	it('is refused for my own solution and for outsiders, and stores no e-mail', async () => {
		const id = await suggest('noa', 'Trees');
		await expect(rate('noa', id, 1)).rejects.toMatchObject({ status: 400 });
		await expect(rate('outsider', id, 1)).rejects.toMatchObject({ status: 403 });
		await rate('dana', id, 1);
		expect(JSON.stringify([db.get(`evaluations/dana--${id}`), doc(q), doc(id)])).not.toContain('@example.com');
	});
});

describe('ending', () => {
	it('is for whoever asked and for admins', async () => {
		const id = await suggest('noa', 'Trees');
		await expect(decide(user('noa'), 'g', q, [id])).rejects.toMatchObject({ status: 403 });
		await decide(user('boss'), 'g', q, [id]);
		expect(doc(q).chatDecision).toMatchObject({ byUid: 'boss' });
	});

	it('writes the result on the question, a grey line in the group, and one notice for each member', async () => {
		const [a, b] = [await suggest('noa', 'Trees'), await suggest('noa', 'Benches')];
		await decide(user('dana'), 'g', q, [a, b, a]);
		expect(doc(q).chatDecision).toMatchObject({ chosen: [{ id: a, text: 'Trees' }, { id: b, text: 'Benches' }], byUid: 'dana' });
		expect(doc('g').chatEvents).toMatchObject([{ kind: 'decided', questionId: q, byName: 'dana' }]);
		const notices = [...db.entries()].filter(([path]) => path.startsWith('inAppNotifications/'));
		// Not the one who ended it, nor who silenced everything.
		expect(notices.map(([, n]) => n.userId).sort()).toEqual(['boss', 'noa']);
		expect(notices[0][1]).toMatchObject({ parentId: q, text: 'Trees · Benches', targetPath: `/g/g/q/${q}` });
	});

	it('stops everything after it', async () => {
		const id = await suggest('noa', 'Trees');
		await decide(user('dana'), 'g', q, [id]);
		const ENDED = { status: 409 };
		await expect(rate('dana', id, 1)).rejects.toMatchObject(ENDED);
		await expect(suggest('dana', 'Benches')).rejects.toMatchObject(ENDED);
		await expect(editSolution(user('noa'), 'g', q, id, 'Other')).rejects.toMatchObject(ENDED);
		await expect(decide(user('boss'), 'g', q, [id])).rejects.toMatchObject(ENDED);
	});

	it('needs a solution of this very question', async () => {
		await expect(decide(user('dana'), 'g', q, [])).rejects.toMatchObject({ status: 400 });
		await expect(decide(user('dana'), 'g', q, ['g'])).rejects.toMatchObject({ status: 404 });
		expect(doc(q).chatDecision).toBeUndefined();
	});
});

describe('reopening', () => {
	const notices = () => [...db.keys()].filter((path) => path.startsWith('inAppNotifications/'));

	it('takes the result and its notices back, keeps the ratings, and lets it end again', async () => {
		const id = await suggest('noa', 'Trees');
		await rate('dana', id, 1);
		await decide(user('dana'), 'g', q, [id]);
		db.set('inAppNotifications/other', { parentId: q });
		await reopen(user('dana'), 'g', q);
		expect(doc(q).chatDecision).toBeUndefined();
		expect(notices()).toEqual(['inAppNotifications/other']);
		expect(doc('g').chatEvents).toMatchObject([{ kind: 'decided' }, { kind: 'reopened', questionId: q, byUid: 'dana' }]);
		expect(doc(id).evaluation).toMatchObject({ numberOfEvaluators: 1 });
		await rate('boss', id, 0.5);
		await decide(user('boss'), 'g', q, [id]);
		expect(doc(q).chatDecision).toMatchObject({ byUid: 'boss' });
	});

	it('is for whoever asked and for admins, and does nothing to an open one', async () => {
		const id = await suggest('noa', 'Trees');
		await decide(user('boss'), 'g', q, [id]);
		await expect(reopen(user('noa'), 'g', q)).rejects.toMatchObject({ status: 403 });
		await reopen(user('boss'), 'g', q);
		await reopen(user('dana'), 'g', q);
		expect(doc('g').chatEvents).toHaveLength(2);
	});
});

it('keeps a suspended member from asking, suggesting, rating and ending', async () => {
	const id = await suggest('noa', 'Trees');
	db.set('chatSuspensions/dana--g', { uid: 'dana', placeId: 'g', until: Date.now() + 60_000, reason: 'spam' });
	for (const attempt of [askQuestion(user('dana'), 'g', 'Again?'), suggest('dana', 'Benches'), rate('dana', id, 1), decide(user('dana'), 'g', q, [id])])
		await expect(attempt).rejects.toMatchObject({ status: 403 });
});
