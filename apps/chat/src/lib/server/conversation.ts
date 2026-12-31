/**
 * Server-only reads of statements (admin SDK, which bypasses `firestore.rules`).
 * Nothing here checks who is asking: `questionAccess.ts` and `groups.ts` do.
 */
import { Collections, OPEN_ACCESS_SCOPE, StatementType, Visibility } from '@freedi/shared-types';
import type { Statement } from '@freedi/shared-types';
import { adminDb } from './firebaseAdmin';

const STATEMENTS = Collections.statements;

/** Don't let an unreachable/hung Firestore hang SSR — bound every admin read. */
const READ_TIMEOUT_MS = 8000;

export function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
	return Promise.race([
		promise,
		new Promise<T>((_, reject) =>
			setTimeout(() => reject(new Error(`Firestore read timed out: ${label}`)), READ_TIMEOUT_MS),
		),
	]);
}

/**
 * Deep-convert a Firestore admin doc into a SvelteKit-serializable POJO.
 * Firestore returns class instances for some types (Timestamp, VectorValue,
 * DocumentReference, GeoPoint) which `+page.server.ts` cannot serialize. We
 * convert Timestamps to millis and drop other non-POJO leaves (e.g. the
 * `embedding` VectorValue the AI pipeline writes — the chat UI never needs it).
 */
function serialize<T>(value: T): T {
	if (value === null || typeof value !== 'object') return value;
	if (Array.isArray(value)) return value.map(serialize) as unknown as T;

	const ctor = (value as { constructor?: { name?: string } }).constructor?.name;
	if (ctor && ctor !== 'Object') {
		const v = value as { toMillis?: () => number };
		if (typeof v.toMillis === 'function') return v.toMillis() as unknown as T;

		return undefined as unknown as T; // drop VectorValue / refs / etc.
	}

	const out: Record<string, unknown> = {};
	for (const [k, val] of Object.entries(value as Record<string, unknown>)) {
		// Older statements, and other Freedi apps, store the writer's address. It never leaves the server.
		if (k === 'email') continue;
		const s = serialize(val);
		if (s !== undefined) out[k] = s;
	}

	return out as T;
}

export function toStatement(data: unknown): Statement {
	return serialize(data) as Statement;
}

/** Fetch a single statement by id (or null). */
export async function getStatement(id: string): Promise<Statement | null> {
	const snap = await withTimeout(adminDb.collection(STATEMENTS).doc(id).get(), `get ${id}`);

	return snap.exists ? toStatement(snap.data()) : null;
}

/**
 * Communities, groups and their messages are read only through `/c` and `/g`,
 * which check membership. Every other route must refuse them.
 */
export async function isInGroupTree(s: Statement): Promise<boolean> {
	if (s.statementType === StatementType.group) return true;
	const topId = s.topParentId;
	if (!topId || topId === s.statementId || topId === 'top') return false;
	const top = await getStatement(topId);

	return top?.statementType === StatementType.group;
}

/**
 * The signed-in user's own evaluations for a set of statements, keyed by
 * statementId → value. evaluationId = `uid--statementId` (one multi-get).
 */
export async function getMyEvaluations(
	uid: string,
	statementIds: string[],
): Promise<Record<string, number>> {
	if (statementIds.length === 0) return {};
	const refs = statementIds.map((id) =>
		adminDb.collection(Collections.evaluations).doc(`${uid}--${id}`),
	);
	const snaps = await withTimeout(adminDb.getAll(...refs), 'my evaluations');
	const out: Record<string, number> = {};
	for (const snap of snaps) {
		if (snap.exists) {
			const v = snap.data()?.evaluation;
			if (typeof v === 'number') out[snap.data()?.statementId as string] = v;
		}
	}

	return out;
}

/** Discovery query: latest public roots (§6 screen 1). */
export async function loadDiscovery(limit = 30): Promise<Statement[]> {
	const snap = await withTimeout(
		adminDb
			.collection(STATEMENTS)
			.where('isRoot', '==', true)
			.where('visibility', '==', Visibility.public)
			.orderBy('lastActivityAt', 'desc')
			.limit(limit)
			.get(),
		'discovery',
	);

	// A question that another Freedi app closed since is not for everyone any more.
	return snap.docs
		.map((d) => toStatement(d.data()))
		.filter((s) => (s.accessScope ?? OPEN_ACCESS_SCOPE) === OPEN_ACCESS_SCOPE);
}
