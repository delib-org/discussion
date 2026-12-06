import { describe, expect, it } from 'vitest';
import type { Statement } from '@freedi/shared-types';
import {
	RUN_GAP_MS,
	SENDER_COLOURS,
	countUnread,
	dayLabel,
	layoutConversation,
	sameDay,
	senderColour,
	ticksFor,
} from '../conversation';

const DAY = 24 * 60 * 60 * 1000;
const NOON = new Date(2026, 11, 6, 12, 0, 0).getTime();

function msg(id: string, creatorId: string, createdAt: number): Statement {
	return { statementId: id, creatorId, createdAt, statement: id } as Statement;
}

describe('dayLabel', () => {
	it('names today, yesterday, a weekday within a week, and older dates', () => {
		expect(dayLabel(NOON - 1000, NOON).kind).toBe('today');
		expect(dayLabel(NOON - DAY, NOON).kind).toBe('yesterday');
		expect(dayLabel(NOON - 3 * DAY, NOON).kind).toBe('weekday');
		expect(dayLabel(NOON - 6 * DAY, NOON).kind).toBe('weekday');
		expect(dayLabel(NOON - 7 * DAY, NOON).kind).toBe('date');
	});

	it('goes by calendar day, not by 24 hours', () => {
		const justAfterMidnight = new Date(2026, 11, 6, 0, 5).getTime();
		const justBeforeMidnight = new Date(2026, 11, 5, 23, 55).getTime();
		expect(dayLabel(justBeforeMidnight, justAfterMidnight).kind).toBe('yesterday');
		expect(sameDay(justBeforeMidnight, justAfterMidnight)).toBe(false);
	});

	it('treats a clock slightly ahead as today', () => {
		expect(dayLabel(NOON + DAY, NOON).kind).toBe('today');
	});
});

describe('layoutConversation', () => {
	it('starts a run on a new sender, a long gap, or a new day', () => {
		const rows = layoutConversation(
			[
				msg('a1', 'a', NOON),
				msg('a2', 'a', NOON + 1000),
				msg('b1', 'b', NOON + 2000),
				msg('b2', 'b', NOON + 2000 + RUN_GAP_MS + 1),
				msg('b3', 'b', NOON + DAY),
			],
			'me',
		);
		expect(rows.map((r) => r.firstInRun)).toEqual([true, false, true, true, true]);
		expect(rows.map((r) => r.newDay)).toEqual([true, false, false, false, true]);
	});

	it('marks the first unread message from someone else, once', () => {
		const messages = [
			msg('old', 'a', NOON - 5000),
			msg('mine', 'me', NOON + 1000),
			msg('new1', 'a', NOON + 2000),
			msg('new2', 'a', NOON + 3000),
		];
		const rows = layoutConversation(messages, 'me', NOON);
		expect(rows.map((r) => r.firstUnread)).toEqual([false, false, true, false]);
		expect(rows[2].firstInRun).toBe(true);
		expect(countUnread(messages, 'me', NOON)).toBe(2);
	});

	it('does not count my own messages as unread', () => {
		const messages = [msg('a1', 'a', NOON + 1000), msg('mine', 'me', NOON + 2000), msg('a2', 'a', NOON + 3000)];
		expect(countUnread(messages, 'me', NOON)).toBe(2);
	});

	it('shows no divider without a last-read time, or when nothing is new', () => {
		const messages = [msg('a1', 'a', NOON), msg('a2', 'a', NOON + 1000)];
		expect(layoutConversation(messages, 'me').some((r) => r.firstUnread)).toBe(false);
		expect(countUnread(messages, 'me')).toBe(0);
		expect(layoutConversation(messages, 'me', NOON + 5000).some((r) => r.firstUnread)).toBe(false);
		expect(countUnread(messages, 'me', NOON + 5000)).toBe(0);
	});

	it('messages that arrive while the group is open are not unread', () => {
		const messages = [msg('new', 'a', NOON + 1000), msg('live', 'a', NOON + 9000)];
		const rows = layoutConversation(messages, 'me', NOON, NOON + 1000);
		expect(rows.map((r) => r.firstUnread)).toEqual([true, false]);
		expect(countUnread(messages, 'me', NOON, NOON + 1000)).toBe(1);
		expect(layoutConversation([msg('live', 'a', NOON + 9000)], 'me', NOON, 0).some((r) => r.firstUnread)).toBe(false);
	});

	it('handles an empty conversation', () => {
		expect(layoutConversation([], 'me', NOON)).toEqual([]);
	});
});

describe('senderColour', () => {
	it('is stable and within the palette', () => {
		expect(senderColour('user-1')).toBe(senderColour('user-1'));
		for (const uid of ['a', 'bb', 'user-123', '']) {
			expect(senderColour(uid)).toBeGreaterThanOrEqual(0);
			expect(senderColour(uid)).toBeLessThan(SENDER_COLOURS);
		}
	});
});

describe('senderColour spread', () => {
	it('uses most of the palette over many ids', () => {
		const used = new Set(Array.from({ length: 200 }, (_, i) => senderColour(`user-${i}-${i * 7919}`)));
		expect(used.size).toBe(SENDER_COLOURS);
	});
});

describe('ticksFor', () => {
	it('is read once everyone else opened the group after the message', () => {
		expect(ticksFor({ createdAt: NOON }, NOON + 1)).toBe('read');
		expect(ticksFor({ createdAt: NOON }, NOON)).toBe('read');
		expect(ticksFor({ createdAt: NOON }, NOON - 1)).toBe('sent');
		expect(ticksFor({ createdAt: NOON }, null)).toBe('sent');
	});
});
