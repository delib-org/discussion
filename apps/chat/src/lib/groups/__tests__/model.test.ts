import { describe, expect, it } from 'vitest';
import { Access, Role, StatementType } from '@freedi/shared-types';
import type { StatementSubscription } from '@freedi/shared-types';
import {
	JoinPolicy,
	accessFor,
	announcementsIdOf,
	canCreateGroup,
	canPost,
	canRead,
	isActiveRole,
	isAdminRole,
	isAnnouncements,
	isCommunity,
	isGroup,
	isMessage,
	lastActivityOf,
	policyOf,
	readByAllUpTo,
	roleOnJoin,
	sortMembers,
	toMemberSummary,
	type MemberSummary,
	subscriptionIdOf,
	unreadCount,
} from '../model';

const community = { statementType: StatementType.group, parentId: 'top' };
const group = { statementType: StatementType.group, parentId: 'c1' };

describe('kinds', () => {
	it('tells a community from a group', () => {
		expect(isCommunity(community)).toBe(true);
		expect(isGroup(community)).toBe(false);
		expect(isGroup(group)).toBe(true);
		expect(isCommunity(group)).toBe(false);
	});

	it('only plain, visible statements are messages', () => {
		expect(isMessage({ statementType: StatementType.statement })).toBe(true);
		expect(isMessage({ statementType: StatementType.statement, hide: true })).toBe(false);
		expect(isMessage({ statementType: StatementType.question })).toBe(false);
	});

	it('finds the announcements group by its fixed id', () => {
		expect(announcementsIdOf('c1')).toBe('c1--announcements');
		expect(isAnnouncements({ statementId: 'c1--announcements', parentId: 'c1' })).toBe(true);
		expect(isAnnouncements({ statementId: 'c2--announcements', parentId: 'c1' })).toBe(false);
	});
});

describe('access', () => {
	it('a community is always closed to outsiders; an open group inherits that', () => {
		expect(accessFor(JoinPolicy.open, 'community')).toBe(Access.moderated);
		expect(accessFor(JoinPolicy.open, 'group')).toBeUndefined();
		expect(accessFor(JoinPolicy.approval, 'group')).toBe(Access.moderated);
		expect(accessFor(JoinPolicy.approval, 'community')).toBe(Access.moderated);
	});

	it('reads the policy back', () => {
		expect(policyOf({ membership: { access: Access.moderated } })).toBe(JoinPolicy.approval);
		expect(policyOf({ membership: { access: Access.openForRegistered } })).toBe(JoinPolicy.open);
		expect(policyOf({})).toBe(JoinPolicy.open);
		expect(policyOf({ membership: { access: Access.moderated }, chatJoin: JoinPolicy.open })).toBe(JoinPolicy.open);
	});

	it('never lets people straight into an invite-only group of another app', () => {
		expect(policyOf({ membership: { access: Access.secret } })).toBe(JoinPolicy.approval);
		expect(policyOf({ membership: { access: Access.secret }, chatJoin: JoinPolicy.open })).toBe(JoinPolicy.approval);
	});

	it('join gives member or waiting', () => {
		expect(roleOnJoin(JoinPolicy.open)).toBe(Role.member);
		expect(roleOnJoin(JoinPolicy.approval)).toBe(Role.waiting);
	});
});

describe('roles', () => {
	it('active and admin roles', () => {
		expect(isActiveRole(Role.member)).toBe(true);
		expect(isActiveRole(Role.creator)).toBe(true);
		expect(isActiveRole(Role.waiting)).toBe(false);
		expect(isActiveRole(undefined)).toBe(false);
		expect(isAdminRole(Role.admin)).toBe(true);
		expect(isAdminRole(Role.member)).toBe(false);
	});

	it('only members read, also in an open scope', () => {
		expect(canRead({ accessScope: 'open' }, null, null)).toBe(false);
		expect(canRead({}, null, null)).toBe(false);
		expect(canRead({ accessScope: 'open' }, Role.member, null)).toBe(true);
		expect(canRead({ accessScope: 'open' }, null, Role.member)).toBe(true);
	});

	it('a ban at the group counts, also when the community governs who reads', () => {
		expect(canRead({ accessScope: 'c1' }, Role.member, Role.member, Role.banned)).toBe(false);
		expect(canRead({ accessScope: 'c1' }, Role.member, Role.member, null)).toBe(true);
	});

	it('canRead in a closed scope mirrors the rules', () => {
		expect(canRead({ accessScope: 'g1' }, null, null)).toBe(false);
		expect(canRead({ accessScope: 'g1' }, Role.waiting, null)).toBe(false);
		expect(canRead({ accessScope: 'g1' }, Role.member, null)).toBe(true);
		expect(canRead({ accessScope: 'g1' }, null, Role.admin)).toBe(true);
		expect(canRead({ accessScope: 'g1' }, Role.member, Role.banned)).toBe(false);
	});

	it('only admins post in announcements', () => {
		const ann = { statementId: 'c1--announcements', parentId: 'c1' };
		expect(canPost(ann, Role.member, Role.member)).toBe(false);
		expect(canPost(ann, Role.admin, null)).toBe(true);
		expect(canPost(ann, Role.member, Role.admin)).toBe(true);
	});

	it('members post in ordinary groups; others do not', () => {
		const g = { statementId: 'g1', parentId: 'c1' };
		expect(canPost(g, Role.member, Role.member)).toBe(true);
		expect(canPost(g, null, Role.member)).toBe(false);
		expect(canPost(g, Role.waiting, Role.member)).toBe(false);
		expect(canPost(g, null, Role.admin)).toBe(true);
		expect(canPost(g, Role.banned, Role.admin)).toBe(false);
	});

	it('only community admins create groups', () => {
		expect(canCreateGroup(Role.admin)).toBe(true);
		expect(canCreateGroup(Role.member)).toBe(false);
		expect(canCreateGroup(null)).toBe(false);
	});
});

describe('counters', () => {
	it('unread is total minus seen, never negative', () => {
		expect(unreadCount({ descendantMessageCount: 10 }, { seenMessageCount: 4 })).toBe(6);
		expect(unreadCount({ descendantMessageCount: 3 }, { seenMessageCount: 5 })).toBe(0);
		expect(unreadCount({}, null)).toBe(0);
		expect(unreadCount({ descendantMessageCount: 2 }, undefined)).toBe(2);
	});

	it('last activity falls back to creation time', () => {
		expect(lastActivityOf({ lastChildUpdate: 5, createdAt: 1 })).toBe(5);
		expect(lastActivityOf({ createdAt: 1 })).toBe(1);
	});

	it('subscription id is uid--statementId', () => {
		expect(subscriptionIdOf('u', 's')).toBe('u--s');
	});
});

describe('members', () => {
	const member = (uid: string, role: Role, lastRead: number, displayName = uid): MemberSummary => ({
		uid,
		role,
		lastRead,
		displayName,
		photoURL: null,
	});

	it('summarises a subscription', () => {
		const summary = toMemberSummary({
			userId: 'u1',
			role: Role.admin,
			user: { uid: 'u1', displayName: 'Dana', photoURL: 'p.png' },
			lastReadTimestamp: 50,
			createdAt: 10,
		} as StatementSubscription);
		expect(summary).toEqual({ uid: 'u1', displayName: 'Dana', photoURL: 'p.png', role: Role.admin, lastRead: 50 });
	});

	it('falls back to the join time when the group was never opened', () => {
		const summary = toMemberSummary({ userId: 'u1', role: Role.member, createdAt: 10 } as StatementSubscription);
		expect(summary.lastRead).toBe(10);
		expect(summary.displayName).toBe('Member');
	});

	it('read-by-all is the slowest other active member', () => {
		const members = [member('me', Role.admin, 999), member('a', Role.member, 30), member('b', Role.member, 20)];
		expect(readByAllUpTo(members, 'me')).toBe(20);
	});

	it('ignores waiting members and is null when alone', () => {
		expect(readByAllUpTo([member('me', Role.admin, 5), member('w', Role.waiting, 1)], 'me')).toBeNull();
		expect(readByAllUpTo([member('me', Role.admin, 5)], 'me')).toBeNull();
	});

	it('sorts me first, then admins, then by name', () => {
		const sorted = sortMembers(
			[member('z', Role.member, 0, 'Zed'), member('me', Role.member, 0, 'Me'), member('b', Role.member, 0, 'Bea'), member('a', Role.admin, 0, 'Yael')],
			'me',
		);
		expect(sorted.map((m) => m.uid)).toEqual(['me', 'a', 'b', 'z']);
	});
});
