/**
 * A question to a group, made of a message in it: anybody suggests solutions, everybody rates them, and
 * whoever asked (or an admin) ends it by choosing what is accepted.
 * Spec: docs/ia/chat-groups-communities.md §22. No Firebase, no Svelte.
 *
 *   - Question = `statements` doc, `statementType: question`, `parentId: <groupId>`.
 *   - Solution = `statements` doc, `statementType: option`, `parentId: <questionId>`.
 *   - Rating   = `evaluations/{uid}--{solutionId}`, one of `RATINGS`.
 */
import { StatementType } from '@freedi/shared-types';
import type { NotificationType, Role, Statement } from '@freedi/shared-types';
import { canManage, canReact } from './model';

export const MAX_QUESTION_LENGTH = 200;
export const MAX_SOLUTION_LENGTH = 500;
/** A screen, and the live listener, load at most this many. */
export const MAX_SOLUTIONS = 200;

/** The five faces, from "not at all" to "very much". The words are translation keys. */
export const RATINGS = [
	{ value: -1, label: 'Not at all' },
	{ value: -0.5, label: 'Rather not' },
	{ value: 0, label: 'In the middle' },
	{ value: 0.5, label: 'Rather yes' },
	{ value: 1, label: 'Very much' },
] as const;

export type Rating = (typeof RATINGS)[number]['value'];
/** What a new solution gets from its writer, who can change it. */
export const OWN_RATING: Rating = 1;
/** My ratings by solution. One without a rating is missing: 0 is a rating too. */
export type Ratings = Record<string, Rating>;

export function isRating(value: unknown): value is Rating {
	return RATINGS.some((r) => r.value === value);
}

/** The face nearest to a rating: other Freedi apps have finer scales. */
export function ratingOf(evaluation: unknown): Rating | undefined {
	if (typeof evaluation !== 'number' || !Number.isFinite(evaluation)) return undefined;

	return isRating(evaluation) ? evaluation : RATINGS[Math.min(4, Math.max(0, Math.round((evaluation + 1) * 2)))].value;
}

export interface Decision {
	/** With their words: the card in the chat shows them without loading the solutions. */
	chosen: { id: string; text: string }[];
	byUid: string;
	byName: string;
	at: number;
	/** Its timer ended it. `by…` is then who set the timer. */
	auto?: boolean;
}

/** When a question ends by itself, and how many of the best solutions are accepted then. */
export interface Timer {
	at: number;
	top: number;
	byUid: string;
	byName: string;
}

export const TOP_COUNTS = [1, 2, 3] as const;
const DAY_MS = 86_400_000;
const MAX_TIMER_MS = 90 * DAY_MS;

export function isTopCount(value: number): boolean {
	return TOP_COUNTS.some((count) => count === value);
}

export function isTimerTime(at: number, now: number = Date.now()): boolean {
	return Number.isFinite(at) && at > now && at <= now + MAX_TIMER_MS;
}

/**
 * A question's document. The fields are this app's own, not in Freedi's types.
 * Not `isChosen` or `results`: Freedi's functions write those by themselves, the
 * highest scores after each rating, and here people choose.
 */
export type GroupQuestion = Statement & {
	chatSolutions?: number;
	/** Those of them that whoever asked did not write. */
	chatOthersSolutions?: number;
	/** How many people rated at least one solution. */
	chatRaters?: number;
	chatDecision?: Decision;
	chatTimer?: Timer;
	/** How many replies the message had when it became a question. They stay readable. */
	chatReplies?: number;
};

export function decisionOf(question: Statement): Decision | null {
	return (question as GroupQuestion).chatDecision ?? null;
}

export function timerOf(question: Statement): Timer | null {
	return (question as GroupQuestion).chatTimer ?? null;
}

export function solutionCountOf(question: Statement): number {
	return (question as GroupQuestion).chatSolutions ?? 0;
}

/** A question from before this was counted: any solution may be of somebody else. */
export function othersSolutionCountOf(question: Statement): number {
	return (question as GroupQuestion).chatOthersSolutions ?? solutionCountOf(question);
}

export function repliesBefore(question: Statement): number {
	return (question as GroupQuestion).chatReplies ?? 0;
}

export function raterCountOf(question: Statement): number {
	return (question as GroupQuestion).chatRaters ?? 0;
}

const DECIDED_SUFFIX = '_decided';

/** The notice that tells a member what was decided. One for each question. */
export function decidedNoticeId(uid: string, questionId: string): string {
	return `${uid}_${questionId}${DECIDED_SUFFIX}`;
}

export function isDecidedNotice(notice: Pick<NotificationType, 'notificationId'>): boolean {
	return notice.notificationId.endsWith(DECIDED_SUFFIX);
}

/** One paragraph: Freedi's functions would split several lines into statements of their own. */
export function cleanText(value: unknown): string {
	return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

export function isSolution(s: Pick<Statement, 'statementType' | 'hide'>): boolean {
	return s.statementType === StatementType.option && !s.hide;
}

function hash(text: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
	h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;

	return (h ^ (h >>> 13)) >>> 0;
}

/**
 * A random order that is another one for each person and stays the same for them.
 * `early` were there when the screen opened: what is suggested meanwhile comes
 * after them, so that nothing moves under a finger.
 */
export function inRandomOrder<T extends Pick<Statement, 'statementId' | 'createdAt'>>(
	solutions: T[],
	uid: string,
	early?: ReadonlySet<string>,
): T[] {
	const isLate = (s: T) => early !== undefined && !early.has(s.statementId);
	const place = new Map(solutions.map((s) => [s.statementId, hash(`${uid}|${s.statementId}`)]));

	return [...solutions].sort((a, b) => {
		if (isLate(a) !== isLate(b)) return isLate(a) ? 1 : -1;
		if (isLate(a)) return a.createdAt - b.createdAt;

		return (place.get(a.statementId) ?? 0) - (place.get(b.statementId) ?? 0) || a.statementId.localeCompare(b.statementId);
	});
}

export interface Result {
	/** Consensus from -100 to 100. */
	score: number;
	/** "+35", "-30", "0". */
	shown: string;
	level: 'high' | 'mid' | 'low';
	pro: number;
	middle: number;
	con: number;
	raters: number;
	/** Many for and many against: the number alone would hide it. */
	split: boolean;
}

const HIGH_SCORE = 30;
const MIN_RATERS_FOR_SPLIT = 4;
const SPLIT_SHARE = 0.3;

const consensusOf = (s: Partial<Pick<Statement, 'evaluation' | 'consensus'>>): number =>
	s.evaluation?.agreement ?? s.consensus ?? 0;

export function resultOf(solution: Partial<Pick<Statement, 'evaluation' | 'consensus'>>): Result {
	const { numberOfEvaluators = 0, numberOfProEvaluators = 0, numberOfConEvaluators = 0 } = solution.evaluation ?? {};
	const pro = Math.max(0, numberOfProEvaluators);
	const con = Math.max(0, numberOfConEvaluators);
	const raters = Math.max(numberOfEvaluators, pro + con);
	// `|| 0`: never "-0".
	const score = raters === 0 ? 0 : Math.round(consensusOf(solution) * 100) || 0;

	return {
		score,
		shown: score > 0 ? `+${score}` : String(score),
		level: score >= HIGH_SCORE ? 'high' : score >= 0 ? 'mid' : 'low',
		pro,
		middle: raters - pro - con,
		con,
		raters,
		split: raters >= MIN_RATERS_FOR_SPLIT && Math.min(pro, con) / raters >= SPLIT_SHARE,
	};
}

/** Highest consensus first; the older one first when they are equal. */
export function byConsensus<T extends Partial<Pick<Statement, 'evaluation' | 'consensus'>> & Pick<Statement, 'createdAt'>>(solutions: T[]): T[] {
	return [...solutions].sort((a, b) => consensusOf(b) - consensusOf(a) || a.createdAt - b.createdAt);
}

/** Those that wait for my rating: everybody's but mine, which got one when I suggested them. */
export function toRate<T extends Pick<Statement, 'creatorId'>>(solutions: T[], uid: string): T[] {
	return solutions.filter((s) => s.creatorId !== uid);
}

/**
 * Results open after my first rating, so that the others' opinions do not steer
 * mine. Somebody who has nothing to rate, because all is theirs, may look too.
 */
export function mayOpenResults(solutions: Pick<Statement, 'statementId' | 'creatorId'>[], uid: string, ratings: Ratings): boolean {
	const others = toRate(solutions, uid);
	if (others.length === 0) return solutions.length > 0;

	return others.some((s) => s.statementId in ratings);
}

/** A person sees the result of what they rated, and of what they suggested. */
export function maySeeResult(solution: Pick<Statement, 'statementId' | 'creatorId'>, uid: string, ratings: Ratings): boolean {
	return solution.creatorId === uid || solution.statementId in ratings;
}

/** Whoever asked may take it back, while nobody else has suggested anything. */
export function mayDelete(question: Pick<Statement, 'creatorId'>, solutions: Pick<Statement, 'creatorId'>[], uid: string): boolean {
	return question.creatorId === uid && toRate(solutions, uid).length === 0;
}

/** Whoever asked, and the admins, choose what is accepted. */
export function mayDecide(question: Pick<Statement, 'creatorId'>, uid: string, role: Role | null, communityRole: Role | null): boolean {
	return canReact(role, communityRole) && (question.creatorId === uid || canManage(role, communityRole));
}
