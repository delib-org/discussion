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
	const snap = (path: string) => ({ exists: db.has(path), id: path.split('/')[1], ref: { path, id: path.split('/')[1] }, data: () => db.get(path) });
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
	const query = (name: string, filters: [string, string, unknown][]) => ({
		where: (field: string, op: string, value: unknown) => query(name, [...filters, [field, op, value]]),
		limit: () => query(name, filters),
		get: async () => {
			const docs = [...db.keys()].filter((p) => p.startsWith(`${name}/`) && filters.every(([f, op, v]) => (op === '<=' ? Number(at(db.get(p), f)) <= Number(v) : at(db.get(p), f) === v))).map(snap);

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
import { decide, deleteQuestion, editSolution, rateSolution, reopen, suggestSolution, turnIntoQuestion } from '../groupQuestions';
import { endDue, setTimer } from '../questionTimer';
import { groupScreenOf } from '../groups';

const user = (uid: string) => ({ uid, displayName: uid, email: `${uid}@example.com`, photoURL: null });
const setRole = (uid: string, id: string, role: string) => db.set(`statementsSubscribe/${uid}--${id}`, { userId: uid, statementId: id, role });
const doc = (id: string) => db.get(`statements/${id}`) as Row & { evaluation: Row };
const rate = (uid: string, id: string, rating: Rating) => rateSolution(user(uid), 'g', q, id, rating);
const suggest = (uid: string, text: string) => suggestSolution(user(uid), 'g', q, text);
/** A message of the group, or a reply to one. */
const say = (id: string, uid: string, statement: string, more: Row = {}) => {
	db.set(`statements/${id}`, { statementId: id, parentId: 'g', topParentId: 'c', parents: ['c', 'g'], statement, creatorId: uid, creator: { uid, displayName: uid }, statementType: 'statement', accessScope: 'c', createdAt: 1, ...more });

	return id;
};
const q = 'q';

beforeEach(async () => {
	db.clear();
	env.CHAT_WITHOUT_FUNCTIONS = 'true';
	for (const [id, parentId] of [['c', 'top'], ['g', 'c'], ['other', 'c']])
		db.set(`statements/${id}`, { statementId: id, parentId, topParentId: 'c', statement: id, creatorId: 'chief', statementType: 'group', accessScope: 'c' });
	setRole('chief', 'c', 'admin');
	setRole('boss', 'g', 'admin');
	for (const uid of ['dana', 'noa', 'quiet']) setRole(uid, 'g', 'member');
	for (const uid of ['boss', 'dana', 'noa', 'quiet', 'outsider']) setRole(uid, 'c', 'member');
	say(q, 'dana', 'How do we improve the garden?');
	await turnIntoQuestion(user('dana'), 'g', q);
	db.set('statements/g', { ...doc('g'), chatEvents: [] });
});

describe('turning a message into a question', () => {
	it('keeps the document in its place, in one line, and says so in the chat', async () => {
		db.set('statements/g', { ...doc('g'), descendantMessageCount: 3, lastSubStatements: [{ statementId: 'm', statement: 'What', description: 'now?' }] });
		say('m', 'dana', 'What', { description: 'cut sh', descendantMessageCount: 2 });
		say('p1', 'dana', 'now?', { parentId: 'm', statementType: 'paragraph', order: 0 });
		await turnIntoQuestion(user('dana'), 'g', 'm');
		expect(doc('m')).toMatchObject({ statementType: 'question', statement: 'What now?', sourceApp: 'chat', parentId: 'g', createdAt: 1, chatSolutions: 0, chatReplies: 2 });
		expect(doc('m').description).toBeUndefined();
		expect(doc('m').editedAt).toBeUndefined();
		expect(db.has('statements/p1')).toBe(false);
		expect(doc('g')).toMatchObject({ descendantMessageCount: 3, lastSubStatements: [{ statement: 'What now?', statementType: 'question' }], chatEvents: [{ kind: 'asked', questionId: 'm', byUid: 'dana' }] });
		expect(await groupScreenOf('m')).toBe('/g/g/q/m');
		expect(await groupScreenOf(say('r', 'noa', 'A reply', { parentId: 'm' }))).toBe('/g/g/b/m');
	});

	it('lets the writer put it in other words, and not an admin', async () => {
		await turnIntoQuestion(user('noa'), 'g', say('m1', 'noa', 'Trees?'), 'Which trees\ndo we plant?');
		expect(doc('m1')).toMatchObject({ statement: 'Which trees do we plant?', editedAt: expect.any(Number) });
		await turnIntoQuestion(user('boss'), 'g', say('m2', 'noa', 'Trees?'), 'My words');
		expect(doc('m2')).toMatchObject({ statementType: 'question', statement: 'Trees?', creatorId: 'noa' });
	});

	it('leaves the pictures out, and is refused when there are no words', async () => {
		const address = 'https://firebasestorage.googleapis.com/v0/b/b.appspot.com/o/statements%2Fg%2Fchat%2Fa.webp?alt=media&token=t';
		say('m', 'dana', 'Which tree?', { description: address });
		say('p1', 'dana', address, { parentId: 'm', statementType: 'paragraph', order: 0 });
		await turnIntoQuestion(user('boss'), 'g', 'm');
		expect(doc('m')).toMatchObject({ statementType: 'question', statement: 'Which tree?' });
		expect(doc('m').editedAt).toBeUndefined();
		say('m2', 'dana', '📷', { description: address });
		say('p2', 'dana', address, { parentId: 'm2', statementType: 'paragraph', order: 0 });
		await expect(turnIntoQuestion(user('boss'), 'g', 'm2')).rejects.toMatchObject({ status: 400 });
		await turnIntoQuestion(user('dana'), 'g', 'm2', 'Which one is it?');
		expect(doc('m2')).toMatchObject({ statement: 'Which one is it?' });
	});

	it('is refused to others, for long texts, and for what is gone or elsewhere', async () => {
		const turn = (uid: string, id: string, group = 'g') => turnIntoQuestion(user(uid), group, id);
		say('m', 'dana', 'Trees?');
		await expect(turn('noa', 'm')).rejects.toMatchObject({ status: 403 });
		await expect(turn('outsider', 'm')).rejects.toMatchObject({ status: 403 });
		setRole('dana', 'other', 'member');
		await expect(turn('dana', 'm', 'other')).rejects.toMatchObject({ status: 404 });
		await expect(turn('dana', say('long', 'dana', 'x'.repeat(201)))).rejects.toMatchObject({ status: 400 });
		await expect(turn('dana', say('gone', 'dana', '', { deletedAt: 5 }))).rejects.toMatchObject({ status: 409 });
		await expect(turn('dana', say('reply', 'dana', 'Hi?', { parentId: 'm' }))).rejects.toMatchObject({ status: 404 });
		db.set('chatHidden/m', { messageId: 'm' });
		await expect(turn('dana', 'm')).rejects.toMatchObject({ status: 409 });
	});

	it('does nothing to one that is a question already', async () => {
		const id = await suggest('noa', 'Trees');
		await turnIntoQuestion(user('dana'), 'g', q, 'Other words?');
		expect(doc(q)).toMatchObject({ statement: 'How do we improve the garden?', chatSolutions: 1 });
		expect(doc(id)).toBeDefined();
	});
});

describe('solutions', () => {
	it('stay under the question and do not make the group unread', async () => {
		const id = await suggest('noa', 'Plant trees');
		expect(doc(id)).toMatchObject({ statementType: 'option', parentId: q, parents: [q], accessScope: 'c' });
		expect(doc(q).chatSolutions).toBe(1);
		expect(doc('g').descendantMessageCount).toBeUndefined();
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
		expect(doc(id)).toMatchObject({ statement: 'Plant many trees', editedAt: expect.any(Number), evaluation: { numberOfEvaluators: 2 } });
	});

	it('start with the highest rating of their writer, who can change it', async () => {
		const id = await suggest('noa', 'An idea of my neighbour');
		expect(db.get(`evaluations/noa--${id}`)).toMatchObject({ evaluation: 1, parentId: q });
		expect(doc(id).evaluation).toMatchObject({ numberOfEvaluators: 1, numberOfProEvaluators: 1, sumEvaluations: 1 });
		await rate('noa', id, -0.5);
		await suggest('noa', 'Another');
		expect(doc(id).evaluation).toMatchObject({ numberOfEvaluators: 1, numberOfProEvaluators: 0, numberOfConEvaluators: 1, sumEvaluations: -0.5 });
		expect(doc(q).chatRaters).toBe(1);
	});
});

describe('rating', () => {
	it('counts each person once for the question, and 0 as a rating', async () => {
		const [a, b] = [await suggest('noa', 'Trees'), await suggest('noa', 'Benches')];
		await rate('dana', a, 0);
		await rate('dana', b, 1);
		await rate('boss', a, -0.5);
		expect(doc(q).chatRaters).toBe(3);
		expect(doc(a).evaluation).toMatchObject({ numberOfEvaluators: 3, numberOfProEvaluators: 1, numberOfConEvaluators: 1, sumEvaluations: 0.5 });
	});

	it('replaces an earlier rating, and does nothing when it arrives twice', async () => {
		const id = await suggest('noa', 'Trees');
		await rate('dana', id, -1);
		await rate('dana', id, 1);
		await rate('dana', id, 1);
		expect(doc(id).evaluation).toMatchObject({ numberOfEvaluators: 2, numberOfProEvaluators: 2, numberOfConEvaluators: 0, sumEvaluations: 2, sumSquaredEvaluations: 2 });
		expect(doc(q).chatRaters).toBe(2);
		expect(doc(id).consensus).toBe(doc(id).evaluation.agreement);
	});

	it('leaves the scores to Freedi’s functions where there are some', async () => {
		env.CHAT_WITHOUT_FUNCTIONS = 'false';
		const id = await suggest('noa', 'Trees');
		await rate('dana', id, 1);
		expect(doc(id).evaluation?.numberOfEvaluators ?? 0).toBe(0);
		expect(db.get(`evaluations/dana--${id}`)).toMatchObject({ evaluation: 1, parentId: q });
		expect(doc(q).chatRaters).toBe(2);
	});

	it('is refused for outsiders, and stores no e-mail', async () => {
		const id = await suggest('noa', 'Trees');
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
		expect(doc(id).evaluation).toMatchObject({ numberOfEvaluators: 2 });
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

describe('the timer', () => {
	const HOUR = 3_600_000;
	const deadlines = () => [...db.keys()].filter((path) => path.startsWith('chatDeadlines/'));
	/** The time has come. */
	const pass = () => {
		db.set(`statements/${q}`, { ...doc(q), chatTimer: { ...(doc(q).chatTimer as Row), at: Date.now() - 1 } });
		db.set(`chatDeadlines/${q}`, { ...db.get(`chatDeadlines/${q}`), at: Date.now() - 1 });
	};

	it('accepts the solutions with the highest consensus, once, and tells everybody', async () => {
		const [bad, good, best] = [await suggest('noa', 'Bad'), await suggest('noa', 'Good'), await suggest('noa', 'Best')];
		await rate('dana', bad, -1);
		await rate('dana', good, 0.5);
		await rate('dana', best, 1);
		await rate('boss', best, 1);
		await setTimer(user('dana'), 'g', q, { at: Date.now() + HOUR, top: 2 });
		expect(await endDue()).toBe(0);
		expect(doc(q).chatDecision).toBeUndefined();
		pass();
		await expect(rate('dana', bad, 1)).rejects.toMatchObject({ status: 409 });
		expect(await endDue()).toBe(1);
		expect(await endDue()).toBe(0);
		expect(doc(q).chatDecision).toMatchObject({ chosen: [{ id: best }, { id: good }], auto: true, byUid: 'dana' });
		expect(doc(q).chatTimer).toBeUndefined();
		expect(deadlines()).toEqual([]);
		expect(doc('g').chatEvents).toMatchObject([{ kind: 'decided', auto: true }]);
		const told = [...db.entries()].filter(([path]) => path.startsWith('inAppNotifications/')).map(([, n]) => n.userId);
		expect(told.sort()).toEqual(['boss', 'dana', 'noa']);
	});

	it('is for whoever asked and for admins, with a time that makes sense', async () => {
		const at = Date.now() + HOUR;
		await expect(setTimer(user('noa'), 'g', q, { at, top: 1 })).rejects.toMatchObject({ status: 403 });
		for (const wrong of [{ at: Date.now() - 1, top: 1 }, { at: NaN, top: 1 }, { at: at + 91 * 24 * HOUR, top: 1 }, { at, top: 4 }])
			await expect(setTimer(user('dana'), 'g', q, wrong)).rejects.toMatchObject({ status: 400 });
		await setTimer(user('boss'), 'g', q, { at, top: 1 });
		expect(doc(q).chatTimer).toMatchObject({ at, top: 1, byUid: 'boss' });
		await setTimer(user('dana'), 'g', q, null);
		expect(doc(q).chatTimer).toBeUndefined();
		expect(deadlines()).toEqual([]);
	});

	it('leaves a question without solutions open, and goes when it ends by hand', async () => {
		await setTimer(user('dana'), 'g', q, { at: Date.now() + HOUR, top: 1 });
		pass();
		expect(await endDue()).toBe(0);
		expect(doc(q).chatTimer).toBeUndefined();
		const id = await suggest('noa', 'Trees');
		await setTimer(user('dana'), 'g', q, { at: Date.now() + HOUR, top: 1 });
		await decide(user('dana'), 'g', q, [id]);
		expect(doc(q).chatTimer).toBeUndefined();
		expect(deadlines()).toEqual([]);
	});
});

describe('deleting', () => {
	it('takes an empty question back: a deleted message in its place, with its replies', async () => {
		db.set('statements/g', { ...doc('g'), lastSubStatements: [{ statementId: 'm', statement: 'Trees?' }] });
		await turnIntoQuestion(user('noa'), 'g', say('m', 'noa', 'Trees?', { descendantMessageCount: 2 }));
		await deleteQuestion(user('noa'), 'g', 'm');
		expect(doc('m')).toMatchObject({ statementType: 'statement', statement: '', deletedAt: expect.any(Number), descendantMessageCount: 2 });
		expect(doc('g')).toMatchObject({ chatEvents: [], lastSubStatements: [] });
		expect(await groupScreenOf('m')).toBe('/g/g/b/m');
	});

	it('takes my own solutions with it, and the words out of notices and quotes', async () => {
		const id = await suggest('dana', 'Trees');
		await rate('noa', id, 1);
		await decide(user('dana'), 'g', q, [id]);
		say('quote', 'noa', 'Yes', { replyTo: { statementId: q, statement: 'How do we' } });
		await deleteQuestion(user('dana'), 'g', q);
		expect(doc(id)).toMatchObject({ statement: '', hide: true });
		expect([...db.keys()].filter((path) => path.startsWith('inAppNotifications/'))).toEqual([]);
		expect(JSON.stringify([doc('g'), doc(q), doc('quote')])).not.toContain('How do we');
		await expect(rate('noa', id, 0)).rejects.toMatchObject({ status: 404 });
	});

	it('is refused once somebody else suggested something, and to anybody else', async () => {
		await expect(deleteQuestion(user('boss'), 'g', q)).rejects.toMatchObject({ status: 403 });
		await suggest('dana', 'Trees');
		await suggest('noa', 'Benches');
		await expect(deleteQuestion(user('dana'), 'g', q)).rejects.toMatchObject({ status: 409 });
		expect(doc(q)).toMatchObject({ statementType: 'question', chatSolutions: 2, chatOthersSolutions: 1 });
	});
});

it('keeps a suspended member from asking, suggesting, rating and ending', async () => {
	const id = await suggest('noa', 'Trees');
	db.set('chatSuspensions/dana--g', { uid: 'dana', placeId: 'g', until: Date.now() + 60_000, reason: 'spam' });
	for (const attempt of [turnIntoQuestion(user('dana'), 'g', say('m', 'dana', 'Again?')), suggest('dana', 'Benches'), rate('dana', id, 1), decide(user('dana'), 'g', q, [id])])
		await expect(attempt).rejects.toMatchObject({ status: 403 });
});
