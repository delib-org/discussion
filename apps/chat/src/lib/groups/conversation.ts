/**
 * Pure helpers for laying out a WhatsApp-style conversation:
 * date separators, runs of messages by the same sender, the unread divider,
 * and a stable colour per sender. No Svelte, no Firebase.
 */
import type { Statement } from '@freedi/shared-types';
import { isGroupQuestion } from './model';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const WEEK = 7 * DAY;
/** Messages by one sender closer than this share a run (one tail, one name). */
export const RUN_GAP_MS = 5 * MINUTE;

export type DayLabel = { kind: 'today' } | { kind: 'yesterday' } | { kind: 'weekday'; date: Date } | { kind: 'date'; date: Date };

function startOfDay(ms: number): number {
	const d = new Date(ms);
	d.setHours(0, 0, 0, 0);

	return d.getTime();
}

export function sameDay(a: number, b: number): boolean {
	return startOfDay(a) === startOfDay(b);
}

/** "Today", "Yesterday", a weekday within the last week, otherwise a date. */
export function dayLabel(ms: number, now: number = Date.now()): DayLabel {
	const diff = startOfDay(now) - startOfDay(ms);
	if (diff <= 0) return { kind: 'today' };
	if (diff <= DAY) return { kind: 'yesterday' };
	if (diff < WEEK) return { kind: 'weekday', date: new Date(ms) };

	return { kind: 'date', date: new Date(ms) };
}

export interface ConversationRow {
	message: Statement;
	/** Show a date chip above this message. */
	newDay: boolean;
	/** First message of a run: gets the tail and (for others) the sender name. */
	firstInRun: boolean;
	/** Show the "unread messages" divider above this message. */
	firstUnread: boolean;
}

/**
 * @param lastReadAt when I last opened the group before this visit (ms); messages
 *   by others after it are unread. 0/undefined = no divider.
 * @param loadedUpTo time of the newest message that was there when I opened the
 *   group. Messages arriving while I watch are not "unread".
 */
export function layoutConversation(
	messages: Statement[],
	myUid: string,
	lastReadAt?: number,
	loadedUpTo: number = Number.POSITIVE_INFINITY,
): ConversationRow[] {
	let unreadMarked = false;

	return messages.map((message, i) => {
		const prev = messages[i - 1];
		const newDay = !prev || !sameDay(prev.createdAt, message.createdAt);
		const firstInRun =
			newDay ||
			// A question is a card, not a bubble: the run begins again after it.
			isGroupQuestion(prev) ||
			prev.creatorId !== message.creatorId ||
			message.createdAt - prev.createdAt > RUN_GAP_MS;
		const isUnread =
			!!lastReadAt &&
			message.creatorId !== myUid &&
			message.createdAt > lastReadAt &&
			message.createdAt <= loadedUpTo;
		const firstUnread = isUnread && !unreadMarked;
		if (firstUnread) unreadMarked = true;

		return { message, newDay, firstInRun: firstInRun || firstUnread, firstUnread };
	});
}

/** Messages from others between my last visit and the moment I opened the group. */
export function countUnread(
	messages: Statement[],
	myUid: string,
	lastReadAt?: number,
	loadedUpTo: number = Number.POSITIVE_INFINITY,
): number {
	if (!lastReadAt) return 0;

	return messages.filter(
		(m) => m.creatorId !== myUid && m.createdAt > lastReadAt && m.createdAt <= loadedUpTo,
	).length;
}

/** Number of sender colours defined in the stylesheet (`--sender-0` … `--sender-7`). */
export const SENDER_COLOURS = 8;

/** Stable colour slot for a sender, so a name keeps its colour across visits. */
export function senderColour(uid: string): number {
	// FNV-1a, then fold the high bits down: the slot is taken from the low bits.
	let h = 0x811c9dc5;
	for (let i = 0; i < uid.length; i++) {
		h ^= uid.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	h = (h ^ (h >>> 15)) >>> 0;

	return h % SENDER_COLOURS;
}

export type Ticks = 'pending' | 'sent' | 'read';

/** My message's tick state: read by all once every other member opened the group after it. */
export function ticksFor(message: Pick<Statement, 'createdAt'>, readByAllUpTo: number | null): Ticks {
	return readByAllUpTo !== null && readByAllUpTo >= message.createdAt ? 'read' : 'sent';
}
