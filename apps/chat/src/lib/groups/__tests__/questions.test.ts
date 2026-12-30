import { describe, expect, it } from 'vitest';
import { calcAgreement, SourceApp, StatementType } from '@freedi/shared-types';
import type { Statement } from '@freedi/shared-types';
import { layoutConversation } from '../conversation';
import { isGroupQuestion, isInConversation } from '../model';
import {
	byConsensus,
	cleanText,
	inRandomOrder,
	isRating,
	mayOpenResults,
	maySeeResult,
	ratingOf,
	resultOf,
} from '../questions';

const solution = (statementId: string, creatorId = 'dana', extra: Partial<Statement> = {}) =>
	({ statementId, creatorId, createdAt: Number(statementId.replace(/\D/g, '')) || 0, statementType: StatementType.option, ...extra }) as Statement;
const many = Array.from({ length: 12 }, (_, i) => solution(`s${i}`));
const ids = (list: Statement[]) => list.map((s) => s.statementId);

/** As Freedi's functions count: [very against, against, middle, for, very for]. */
const rated = (counts: number[]): Pick<Statement, 'evaluation'> => {
	const values = [-1, -0.5, 0, 0.5, 1];
	const sum = counts.reduce((all, n, i) => all + n * values[i], 0);
	const squares = counts.reduce((all, n, i) => all + n * values[i] ** 2, 0);
	const raters = counts.reduce((all, n) => all + n, 0);

	return {
		evaluation: {
			agreement: calcAgreement(sum, squares, raters),
			sumEvaluations: sum,
			numberOfEvaluators: raters,
			numberOfProEvaluators: counts[3] + counts[4],
			numberOfConEvaluators: counts[0] + counts[1],
		} as Statement['evaluation'],
	};
};

describe('ratings', () => {
	it('takes only the five faces', () => {
		expect([-1, -0.5, 0, 0.5, 1].every(isRating)).toBe(true);
		expect([2, 0.3, '1', null, NaN].some(isRating)).toBe(false);
	});

	it('shows a finer rating of another app as the nearest face', () => {
		expect([ratingOf(0.8), ratingOf(-0.9), ratingOf(0.1), ratingOf(7), ratingOf(undefined)]).toEqual([1, -1, 0, 1, undefined]);
	});
});

describe('inRandomOrder', () => {
	it('stays the same for one person and differs between people', () => {
		const mine = ids(inRandomOrder(many, 'me'));
		expect(ids(inRandomOrder([...many].reverse(), 'me'))).toEqual(mine);
		expect(mine).not.toEqual(ids(many));
		expect(ids(inRandomOrder(many, 'noa'))).not.toEqual(mine);
	});

	it('gives every solution a fair chance to be first', () => {
		const first = new Map<string, number>();
		const four = many.slice(0, 4);
		for (let i = 0; i < 2000; i++) {
			const [{ statementId }] = inRandomOrder(four, `person-${i}`);
			first.set(statementId, (first.get(statementId) ?? 0) + 1);
		}
		for (const { statementId } of four) expect(first.get(statementId)).toBeGreaterThan(400);
	});

	it('puts what was suggested meanwhile at the end, and moves nothing else', () => {
		const early = new Set(ids(many));
		const before = ids(inRandomOrder(many, 'me', early));
		expect(ids(inRandomOrder([...many, solution('s90'), solution('s80')], 'me', early))).toEqual([...before, 's80', 's90']);
	});
});

describe('resultOf', () => {
	it('gives the numbers of the design', () => {
		expect(resultOf(rated([0, 1, 2, 6, 9]))).toMatchObject({ shown: '+35', level: 'high', pro: 15, middle: 2, con: 1, split: false });
		expect(resultOf(rated([5, 3, 2, 3, 5]))).toMatchObject({ shown: '-30', level: 'low', pro: 8, middle: 2, con: 8, split: true });
	});

	it('has no score without ratings', () => {
		expect(resultOf({})).toMatchObject({ score: 0, shown: '0', raters: 0, split: false });
	});

	it('does not call two people split', () => {
		expect(resultOf(rated([1, 0, 0, 0, 1])).split).toBe(false);
	});
});

describe('who sees results', () => {
	it('opens them after the first rating, also when it is 0', () => {
		expect(mayOpenResults(many, 'me', {})).toBe(false);
		expect(mayOpenResults(many, 'me', { s3: 0 })).toBe(true);
	});

	it('opens them for somebody who has nothing to rate', () => {
		expect(mayOpenResults([solution('s1', 'me')], 'me', {})).toBe(true);
		expect(mayOpenResults([], 'me', {})).toBe(false);
	});

	it('shows only what I rated or suggested', () => {
		expect(maySeeResult(solution('s1'), 'me', {})).toBe(false);
		expect(maySeeResult(solution('s1'), 'me', { s1: 0 })).toBe(true);
		expect(maySeeResult(solution('s1', 'me'), 'me', {})).toBe(true);
	});

	it('sorts by consensus, the older one first when equal', () => {
		const list = [solution('s1', 'a', rated([3, 0, 0, 0, 0])), solution('s3'), solution('s2'), solution('s4', 'a', rated([0, 0, 0, 0, 9]))];
		expect(ids(byConsensus(list))).toEqual(['s4', 's2', 's3', 's1']);
	});
});

describe('in the conversation', () => {
	const question = { statementId: 'q', creatorId: 'noa', createdAt: 1, statementType: StatementType.question, sourceApp: SourceApp.CHAT } as Statement;

	it('shows questions that were asked in the chat, not those of other Freedi apps', () => {
		expect(isGroupQuestion(question)).toBe(true);
		expect(isInConversation({ ...question, sourceApp: SourceApp.MAIN })).toBe(false);
		expect(isInConversation({ ...question, hide: true })).toBe(false);
		expect(isInConversation(solution('s1'))).toBe(false);
	});

	it('shows the name again on a message right after the card', () => {
		const after = { ...question, statementId: 'm', createdAt: 2, statementType: StatementType.statement };
		expect(layoutConversation([question, after], 'me').map((r) => r.firstInRun)).toEqual([true, true]);
	});
});

it('keeps a text in one paragraph', () => {
	expect(cleanText('  plant \n\n trees ')).toBe('plant trees');
	expect(cleanText(null)).toBe('');
});
