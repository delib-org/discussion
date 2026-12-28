import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const { docs } = vi.hoisted(() => ({ docs: new Map<string, Row>() }));

vi.mock('../firebaseAdmin', () => {
	const snap = (path: string) => ({ exists: docs.has(path), id: path.split('/')[1], data: () => docs.get(path) });
	const ref = (path: string) => ({
		path,
		get: async () => snap(path),
		set: async (data: Row) => void docs.set(path, data),
		update: async (data: Row) => void docs.set(path, { ...docs.get(path), ...data }),
		delete: async () => void docs.delete(path),
	});
	const write = (r: { path: string }, data: Row, options?: { merge?: boolean }) =>
		void docs.set(r.path, options?.merge ? { ...docs.get(r.path), ...data } : data);
	const update = (r: { path: string }, data: Row) => void docs.set(r.path, { ...docs.get(r.path), ...data });

	return {
		adminDb: {
			collection: (name: string) => ({
				doc: (id: string) => ref(`${name}/${id}`),
				where: (field: string, _op: string, value: unknown) => ({
					get: async () => ({
						docs: [...docs]
							.filter(([path, row]) => path.startsWith(`${name}/`) && row[field] === value)
							.map(([path]) => snap(path)),
					}),
				}),
			}),
			getAll: async (...refs: { path: string }[]) => refs.map((r) => snap(r.path)),
			batch: () => ({ set: write, update, commit: async () => undefined }),
			runTransaction: async (run: (tx: unknown) => Promise<unknown>) =>
				run({ get: async (r: { path: string }) => snap(r.path), set: write, update }),
		},
	};
});
vi.mock('../withoutFunctions', () => ({ afterReply: vi.fn() }));

import { Visibility } from '@freedi/shared-types';
import { loadConversation, readableParent } from '../questionAccess';
import { createRootQuestion, evaluate, sendMessage } from '../writeActions';

const person = (uid: string) => ({ uid, displayName: uid, email: `${uid}@example.test`, photoURL: null });
const [alice, bob, stranger] = ['alice', 'bob', 'stranger'].map(person);

const statement = (statementId: string, extra: Row = {}): Row => ({
	statementId,
	statement: `text of ${statementId}`,
	statementType: 'question',
	parentId: 'top',
	topParentId: statementId,
	creatorId: 'alice',
	creator: { uid: 'alice', displayName: 'Alice', email: 'alice@example.test' },
	accessScope: 'open',
	...extra,
});
const put = (row: Row) => docs.set(`statements/${row.statementId}`, row);
const role = (uid: string, id: string, value: string) => docs.set(`statementsSubscribe/${uid}--${id}`, { role: value });
const roleOf = (uid: string, id: string) => docs.get(`statementsSubscribe/${uid}--${id}`)?.role;
const idsIn = (load: { statements: { statementId: string }[] }) => load.statements.map((s) => s.statementId).sort();

beforeEach(() => docs.clear());

describe('a private question', () => {
	const makePrivate = () => createRootQuestion(alice, { text: 'Secret?', visibility: Visibility.private });

	it('is stored closed for the database rules, with its creator as admin', async () => {
		const q = await makePrivate();
		expect(q.accessScope).toBe(q.statementId);
		expect(q.membership?.access).toBe('secret');
		expect(roleOf('alice', q.statementId)).toBe('admin');
	});

	it('its answers are closed too', async () => {
		const q = await makePrivate();
		const answer = await sendMessage(alice, { parentId: q.statementId, kind: 'propose-option', text: 'Yes' });
		expect(answer.accessScope).toBe(q.statementId);
	});

	it('a stranger can not read, answer or vote', async () => {
		const q = await makePrivate();
		const answer = await sendMessage(alice, { parentId: q.statementId, kind: 'propose-option', text: 'Yes' });
		const before = docs.size;
		await expect(loadConversation(q.statementId, null)).rejects.toMatchObject({ status: 401 });
		await expect(loadConversation(q.statementId, stranger)).rejects.toMatchObject({ status: 403 });
		await expect(
			sendMessage(stranger, { parentId: q.statementId, kind: 'propose-option', text: 'Hi' }),
		).rejects.toMatchObject({ status: 403 });
		await expect(evaluate(stranger, answer.statementId, 1)).rejects.toMatchObject({ status: 403 });
		expect(docs.size).toBe(before);
	});

	it('someone invited gets a role on the first visit, and can answer', async () => {
		const q = await makePrivate();
		put({ ...docs.get(`statements/${q.statementId}`), memberIds: ['alice', 'bob'] });
		await loadConversation(q.statementId, bob);
		expect(roleOf('bob', q.statementId)).toBe('member');
		await sendMessage(bob, { parentId: q.statementId, kind: 'propose-option', text: 'Hi' });
	});

	it('refuses an unknown visibility', async () => {
		await expect(createRootQuestion(alice, { text: 'Q', visibility: 'x' as never })).rejects.toMatchObject({ status: 400 });
	});
});

describe('a question that another Freedi app closed', () => {
	beforeEach(() => {
		put(statement('q', { accessScope: 'q', membership: { access: 'secret' } }));
		put(statement('a', { parentId: 'q', topParentId: 'q', accessScope: 'q', statementType: 'option' }));
	});

	it('only its members read it', async () => {
		await expect(loadConversation('q', null)).rejects.toMatchObject({ status: 401 });
		await expect(loadConversation('q', stranger)).rejects.toMatchObject({ status: 403 });
		role('bob', 'q', 'member');
		expect(idsIn(await loadConversation('q', bob))).toEqual(['a', 'q']);
	});

	it.each(['banned', 'waiting'])('not someone who is %s', async (value) => {
		role('bob', 'q', value);
		await expect(loadConversation('q', bob)).rejects.toMatchObject({ status: 403 });
	});

	it('is closed also before its scope is stamped', async () => {
		put(statement('q', { accessScope: undefined, membership: { access: 'secret' } }));
		put(statement('a', { parentId: 'q', topParentId: 'q', accessScope: undefined, statementType: 'option' }));
		await expect(loadConversation('q', null)).rejects.toMatchObject({ status: 401 });
		await expect(loadConversation('a', stranger)).rejects.toMatchObject({ status: 403 });
	});
});

describe('an open question', () => {
	it('anyone reads it, without email addresses', async () => {
		put(statement('q'));
		expect(JSON.stringify(await loadConversation('q', null))).not.toContain('@');
	});

	it('leaves out a closed part for who is not in it', async () => {
		put(statement('q'));
		put(statement('sub', { parentId: 'q', topParentId: 'q', accessScope: 'sub', membership: { access: 'secret' } }));
		put(statement('in', { parentId: 'sub', topParentId: 'q', accessScope: 'sub', statementType: 'option' }));
		expect(idsIn(await loadConversation('q', null))).toEqual(['q']);
		expect(idsIn(await loadConversation('q', stranger))).toEqual(['q']);
		role('bob', 'sub', 'member');
		expect(idsIn(await loadConversation('q', bob))).toEqual(['in', 'q', 'sub']);
	});

	it('does not show a closed question above it', async () => {
		put(statement('q', { accessScope: 'q', membership: { access: 'secret' } }));
		put(statement('sub', { parentId: 'q', topParentId: 'q', membership: { access: 'openToAll' } }));
		const { root } = await loadConversation('sub', null);
		expect(await readableParent(root, null)).toBeNull();
	});

	it('stores no email address with an answer or a vote', async () => {
		put(statement('q'));
		const answer = await sendMessage(bob, { parentId: 'q', kind: 'propose-option', text: 'Hi' });
		await evaluate(bob, answer.statementId, 1);
		const written = [...docs].filter(([path]) => path !== 'statements/q');
		expect(JSON.stringify(written)).not.toContain('bob@');
	});
});
