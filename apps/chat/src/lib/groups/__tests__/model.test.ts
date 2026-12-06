import { describe, expect, it } from 'vitest';
import { Access, Role, StatementType } from '@freedi/shared-types';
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
	roleOnJoin,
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
	it('an open community is open to registered users; an open group inherits', () => {
		expect(accessFor(JoinPolicy.open, 'community')).toBe(Access.openForRegistered);
		expect(accessFor(JoinPolicy.open, 'group')).toBeUndefined();
		expect(accessFor(JoinPolicy.approval, 'group')).toBe(Access.moderated);
		expect(accessFor(JoinPolicy.approval, 'community')).toBe(Access.moderated);
	});

	it('reads the policy back', () => {
		expect(policyOf({ membership: { access: Access.moderated } })).toBe(JoinPolicy.approval);
		expect(policyOf({ membership: { access: Access.openForRegistered } })).toBe(JoinPolicy.open);
		expect(policyOf({})).toBe(JoinPolicy.open);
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

	it('canRead mirrors the rules', () => {
		expect(canRead({ accessScope: 'open' }, null, null)).toBe(true);
		expect(canRead({}, null, null)).toBe(true);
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
