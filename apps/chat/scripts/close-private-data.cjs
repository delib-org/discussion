/**
 * Brings what the chat stored before to the rules it follows now:
 *   1. private questions: closed for the database rules, with a role for each member
 *   2. open communities: only members can read, joining stays open
 *   3. email addresses: removed from statements, votes and copies of statements
 * Only what the chat app made (`sourceApp: chat`), and what is filed under it: the
 * later lines of a message are stored without that mark. Safe to run again.
 *
 * Reports only. To write, add --execute. The project must always be named:
 *   node apps/chat/scripts/close-private-data.cjs --project freedi-test
 *   node apps/chat/scripts/close-private-data.cjs --project freedi-test --execute
 *
 * Deploy the new chat first: the old one would show open communities as "ask to join".
 * Prints ids and counts, never an address or a text.
 */
const { initializeApp } = require('firebase-admin/app');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');
const { Access, Collections, Role, SourceApp, StatementType, Visibility, resolveAccessScope, statementToSimpleStatement } =
	require('@freedi/shared-types');

const BATCH = 100;
const PAUSE_MS = 1000;
const MAX_IN = 30;

const args = process.argv.slice(2);
const execute = args.includes('--execute');
const projectId = args[args.indexOf('--project') + 1];
if (!args.includes('--project') || !projectId || projectId.startsWith('--')) {
	console.error('Name the project: --project <id>');
	process.exit(1);
}
initializeApp({ projectId });
const db = getFirestore();
const statements = db.collection(Collections.statements);
const subscriptions = db.collection(Collections.statementsSubscribe);

/** Path → { ref, data, create }. Changes to one document are written once. */
const changes = new Map();
const counts = {};
const count = (what) => (counts[what] = (counts[what] ?? 0) + 1);

function change(ref, data) {
	const known = changes.get(ref.path) ?? { ref, data: {} };
	Object.assign(known.data, data);
	changes.set(ref.path, known);
}

const hasEmail = (person) => person != null && typeof person === 'object' && 'email' in person;

/** The same value with no `email` key anywhere in it. */
function clean(value) {
	if (Array.isArray(value)) return value.map(clean);
	if (value === null || typeof value !== 'object' || value.constructor !== Object) return value;

	return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'email').map(([key, v]) => [key, clean(v)]));
}

async function closeTree(root, membership, extra) {
	const id = root.statementId;
	const tree = (await statements.where('topParentId', '==', id).get()).docs.map((d) => ({ ref: d.ref, data: d.data() }));
	const levels = new Map(tree.map(({ data }) => [data.statementId, data]));
	levels.set(id, { ...root, membership });
	change(statements.doc(id), { 'membership.access': membership.access, accessScope: id, ...extra });

	for (const { ref, data } of tree) {
		if (data.statementId === id) continue;
		const above = [];
		const seen = new Set([data.statementId]);
		for (let up = levels.get(data.parentId); up && !seen.has(up.statementId); up = levels.get(up.parentId)) {
			above.push(up);
			seen.add(up.statementId);
		}
		// A chain that does not reach the top: closed is the safe reading.
		if (above.at(-1)?.statementId !== id) above.push(levels.get(id));
		const accessScope = resolveAccessScope(data, above);
		if (accessScope === data.accessScope) continue;
		change(ref, { accessScope });
		count('statements inside them, closed');
	}
}

async function closePrivateQuestions(all) {
	const roots = all.filter((s) => s.parentId === 'top' && s.visibility === Visibility.private);
	for (const root of roots) {
		const access = root.membership?.access;
		if (access !== Access.secret && access !== Access.moderated) {
			await closeTree(root, { ...root.membership, access: Access.secret }, {});
			count('private questions, closed');
		}
		for (const uid of new Set(root.memberIds ?? [])) {
			const ref = subscriptions.doc(`${uid}--${root.statementId}`);
			const known = (await ref.get()).data();
			if (known?.role) continue;
			const now = Date.now();
			const isCreator = uid === root.creatorId;
			change(ref, {
				statementsSubscribeId: ref.id,
				statementId: root.statementId,
				userId: uid,
				role: isCreator ? Role.admin : Role.member,
				lastUpdate: now,
				// Someone who follows it already keeps what they chose to hear.
				...(known
					? {}
					: {
							user: clean(isCreator ? root.creator : { uid, displayName: 'Member' }),
							statement: clean(statementToSimpleStatement(root)),
							parentId: root.parentId,
							topParentId: root.statementId,
							statementType: root.statementType,
							createdAt: now,
							getInAppNotification: false,
							getPushNotification: false,
							getEmailNotification: false,
						}),
			});
			count('members of private questions, given a role');
		}
	}
}

async function closeOpenCommunities(all) {
	const open = all.filter(
		(s) =>
			s.statementType === StatementType.group &&
			s.parentId === 'top' &&
			s.membership?.access !== Access.moderated &&
			s.membership?.access !== Access.secret,
	);
	for (const community of open) {
		await closeTree(community, { ...community.membership, access: Access.moderated }, { chatJoin: 'open' });
		count('open communities, closed to outsiders');
	}
}

function removeEmails(all) {
	for (const s of all) {
		const patch = {};
		if (hasEmail(s.creator)) patch['creator.email'] = FieldValue.delete();
		if (JSON.stringify(s.lastSubStatements ?? []).includes('"email":')) patch.lastSubStatements = clean(s.lastSubStatements);
		if (Object.keys(patch).length === 0) continue;
		change(statements.doc(s.statementId), patch);
		count('statements with an email address');
	}
}

async function removeCopiedEmails(ids) {
	for (let i = 0; i < ids.length; i += MAX_IN) {
		const some = ids.slice(i, i + MAX_IN);
		const [votes, subs] = await Promise.all([
			db.collection(Collections.evaluations).where('statementId', 'in', some).get(),
			subscriptions.where('statementId', 'in', some).get(),
		]);
		for (const doc of votes.docs) {
			if (!hasEmail(doc.data().evaluator)) continue;
			change(doc.ref, { 'evaluator.email': FieldValue.delete() });
			count('votes with an email address');
		}
		for (const doc of subs.docs) {
			// `user.email` stays: Freedi's functions send email notices to it.
			if (!hasEmail(doc.data().statement?.creator)) continue;
			change(doc.ref, { 'statement.creator.email': FieldValue.delete() });
			count('subscriptions with the email address of a writer');
		}
	}
}

/** `set` with merge does not read dots in keys as paths, so new documents are written apart. */
async function write() {
	const all = [...changes.values()];
	for (let i = 0; i < all.length; i += BATCH) {
		const some = all.slice(i, i + BATCH);
		const exists = await db.getAll(...some.map(({ ref }) => ref));
		const batch = db.batch();
		some.forEach(({ ref, data }, n) => {
			if (exists[n].exists) batch.update(ref, data);
			else if (ref.parent.id === Collections.statementsSubscribe) batch.create(ref, data);
		});
		await batch.commit();
		console.info(`${Math.min(i + BATCH, all.length)} of ${all.length} written`);
		// Every write starts Freedi's functions: give them time.
		if (i + BATCH < all.length) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
	}
}

/** What the chat made, and everything under a community or question it made. */
async function withWhatIsUnder(made) {
	const all = new Map(made.map((s) => [s.statementId, s]));
	const tops = made.filter((s) => s.parentId === 'top').map((s) => s.statementId);
	for (let i = 0; i < tops.length; i += MAX_IN) {
		const under = await statements.where('topParentId', 'in', tops.slice(i, i + MAX_IN)).get();
		for (const doc of under.docs) all.set(doc.id, { ...doc.data(), statementId: doc.id });
	}

	return [...all.values()];
}

async function main() {
	const where = process.env.FIRESTORE_EMULATOR_HOST ? `emulator ${process.env.FIRESTORE_EMULATOR_HOST}` : 'the real database';
	console.info(`Project ${projectId}, ${where}. ${execute ? 'WRITING.' : 'Report only, nothing is written.'}`);
	const all = (await statements.where('sourceApp', '==', SourceApp.CHAT).get()).docs.map((d) => ({
		...d.data(),
		statementId: d.id,
	}));
	console.info(`${all.length} statements made by the chat`);

	await closePrivateQuestions(all);
	await closeOpenCommunities(all);
	const everything = await withWhatIsUnder(all);
	console.info(`${everything.length} with what is filed under them`);
	removeEmails(everything);
	await removeCopiedEmails(everything.map((s) => s.statementId));

	for (const [what, n] of Object.entries(counts)) console.info(`${String(n).padStart(6)}  ${what}`);
	console.info(`${String(changes.size).padStart(6)}  documents to write in total`);
	if (execute) await write();
}

main().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
