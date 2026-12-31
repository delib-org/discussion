/**
 * Who may read a question page, and so also answer, vote and follow there. The
 * admin SDK skips firestore.rules, so every route to a question asks here.
 *
 * Two settings count, and both must agree:
 *   - `visibility: private` (this app): only the uids in `memberIds`.
 *   - `accessScope` (all Freedi apps): 'open', or the id of the level whose
 *     members may read. Mirrors the rules, with `canRead`.
 */
import { error, isHttpError } from '@sveltejs/kit';
import {
	Collections,
	OPEN_ACCESS_SCOPE,
	Role,
	Visibility,
	resolveAccessScope,
	statementToSimpleStatement,
} from '@freedi/shared-types';
import type { Statement, StatementSubscription } from '@freedi/shared-types';
import { TOP_PARENT, isActiveRole, isAdminRole, subscriptionIdOf } from '$lib/groups/model';
import { adminDb } from './firebaseAdmin';
import { getStatement, isInGroupTree, toStatement, withTimeout } from './conversation';
import { rolesOf } from './groups';
import { publicUser } from './people';
import type { SessionUser } from './writeActions';

/** Someone signed in, or null. */
type Reader = { uid: string } | null;

export interface ConversationLoad {
	root: Statement;
	statements: Statement[];
}

/** The top of the tree a statement is in, or null when it is the top itself. */
function topIdOf(s: Statement): string | null {
	return s.topParentId && s.topParentId !== TOP_PARENT && s.topParentId !== s.statementId ? s.topParentId : null;
}

/** The stored scope. An old statement may have none yet; then it follows its own setting, or the top's. */
async function scopeOf(s: Statement): Promise<string> {
	if (s.accessScope) return s.accessScope;
	const topId = topIdOf(s);
	const top = topId ? await getStatement(topId) : null;
	if (top?.accessScope && !s.membership?.access) return top.accessScope;

	return resolveAccessScope(s, top ? [top] : []);
}

function mayEnter(scope: string, topId: string | null, roles: Map<string, Role>): boolean {
	if (scope === OPEN_ACCESS_SCOPE) return true;
	const here = roles.get(scope);
	const above = topId ? roles.get(topId) : undefined;
	if ([here, above].some((role) => role === Role.banned || role === Role.waiting)) return false;

	return isActiveRole(here) || isAdminRole(above);
}

/** Throws 401 or 403 when this person may not read the statement. */
export async function assertCanRead(s: Statement, user: Reader): Promise<void> {
	const visibility = s.visibility ?? Visibility.public;
	const isListed = visibility === Visibility.public || visibility === Visibility.unlisted;
	const scope = await scopeOf(s);
	if (isListed && scope === OPEN_ACCESS_SCOPE) return;

	if (!user) throw error(401, 'Sign in to view this private conversation');
	const topId = topIdOf(s);
	const roles = await rolesOf(user.uid, [scope, topId ?? '', s.statementId].filter((id) => id !== OPEN_ACCESS_SCOPE));
	const isBanned = [...roles.values()].includes(Role.banned);
	// Someone invited to a private question is in `memberIds` before they have a role.
	const isIn = isListed ? mayEnter(scope, topId, roles) : (s.memberIds ?? []).includes(user.uid);
	if (isBanned || !isIn) throw error(403, 'You are not a member of this conversation');
}

/** The statement when it exists outside groups and this person may read it, or an error. */
export async function readableStatement(id: string, user: Reader, missing = 'Question not found'): Promise<Statement> {
	const statement = await getStatement(id);
	if (!statement || (await isInGroupTree(statement))) throw error(404, missing);
	await assertCanRead(statement, user);

	return statement;
}

/** The question above a sub-question, or null when there is none this person may read. */
export async function readableParent(s: Statement, user: Reader): Promise<Statement | null> {
	if (!s.parentId || s.parentId === TOP_PARENT) return null;
	try {
		return await readableStatement(s.parentId, user);
	} catch (e) {
		if (isHttpError(e)) return null;
		throw e;
	}
}

/** A tree can hold a private level of its own, whose members are not those of the whole tree. */
async function onlyReadable(root: Statement, all: Statement[], user: Reader): Promise<Statement[]> {
	const rootScope = await scopeOf(root);
	const scopeIn = (s: Statement) => s.accessScope ?? (s.membership?.access ? resolveAccessScope(s, []) : rootScope);
	const others = [...new Set(all.map(scopeIn))].filter((id) => id !== OPEN_ACCESS_SCOPE && id !== rootScope);
	if (others.length === 0) return all;

	const topId = topIdOf(root) ?? root.statementId;
	const roles = user ? await rolesOf(user.uid, [...others, topId]) : new Map<string, Role>();
	const open = new Set([OPEN_ACCESS_SCOPE, rootScope, ...others.filter((id) => mayEnter(id, topId, roles))]);

	return all.filter((s) => open.has(scopeIn(s)));
}

/** The subscription of a private question's member. Quiet: what to hear is theirs to choose. */
export function memberSubscription(root: Statement, user: SessionUser, role: Role): StatementSubscription {
	const now = Date.now();

	return {
		statementsSubscribeId: subscriptionIdOf(user.uid, root.statementId),
		statementId: root.statementId,
		userId: user.uid,
		role,
		user: publicUser(user),
		statement: statementToSimpleStatement(root),
		parentId: root.parentId,
		topParentId: root.statementId,
		statementType: root.statementType,
		createdAt: now,
		lastUpdate: now,
		getInAppNotification: false,
		getPushNotification: false,
		getEmailNotification: false,
	};
}

/**
 * Live updates are read by the browser itself, under firestore.rules, which ask
 * for a role. An invite writes only `memberIds`, so the role is added on the
 * first visit. A role that is already there is never changed.
 */
async function giveRoleToMember(root: Statement, user: SessionUser): Promise<void> {
	if (root.visibility !== Visibility.private || root.accessScope !== root.statementId) return;
	const ref = adminDb.collection(Collections.statementsSubscribe).doc(subscriptionIdOf(user.uid, root.statementId));
	try {
		await adminDb.runTransaction(async (tx) => {
			if ((await tx.get(ref)).data()?.role) return;
			const role = root.creatorId === user.uid ? Role.admin : Role.member;
			tx.set(ref, memberSubscription(root, user, role), { merge: true });
		});
	} catch (e) {
		// The page itself still works, only without live updates.
		console.error('[chat] member role not stored:', e instanceof Error ? e.message : e);
	}
}

/** The full subtree under a root question, for SSR. `user` is null when signed out. */
export async function loadConversation(rootId: string, user: SessionUser | null): Promise<ConversationLoad> {
	const root = await readableStatement(rootId, user);
	if (user) await giveRoleToMember(root, user);

	// All descendants share topParentId === root.statementId.
	const snap = await withTimeout(
		adminDb.collection(Collections.statements).where('topParentId', '==', root.statementId).get(),
		'conversation subtree',
	);
	const statements = await onlyReadable(root, snap.docs.map((d) => toStatement(d.data())), user);
	// Ensure the root itself is present in the flat list.
	if (!statements.some((s) => s.statementId === root.statementId)) statements.push(root);

	return { root, statements };
}
