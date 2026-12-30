/** My ratings on the screen of one question: they show at once, and are saved in the background. */
import type { Statement } from '@freedi/shared-types';
import { get } from 'svelte/store';
import { t } from '$lib/i18n';
import { updateScreen } from '$lib/screens';
import { questionPath } from './model';
import type { Rating, Ratings } from './questions';

export class SolutionRatings {
	/** What I chose on this screen. */
	#picks = $state.raw<Ratings>({});
	/** What the server took of it. */
	#taken: Ratings = {};
	error = $state('');
	#saving: Promise<void> = Promise.resolve();
	#saved: () => Ratings;

	readonly mine = $derived.by((): Ratings => ({ ...this.#saved(), ...this.#picks }));

	constructor(saved: () => Ratings) {
		this.#saved = saved;
	}

	/** Another question is on screen now. */
	reset() {
		this.#picks = {};
		this.#taken = {};
		this.error = '';
	}

	rate(groupId: string, questionId: string, solution: Statement, rating: Rating) {
		const id = solution.statementId;
		if (this.mine[id] === rating) return;
		this.#picks = { ...this.#picks, [id]: rating };
		this.error = '';
		const taken = this.#taken;
		// One at a time, so a quick change of mind is saved in the right order.
		this.#saving = this.#saving.then(async () => {
			try {
				const res = await fetch(`${questionPath(groupId, questionId)}/rate`, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ solutionId: id, rating }),
				});
				if (!res.ok) throw new Error(`status ${res.status}`);
				taken[id] = rating;
				updateScreen(`q/${questionId}`, (screen) => ({ ...screen, myRatings: { ...screen.myRatings, [id]: rating } }));
			} catch (e) {
				console.error('[chat] rating not saved:', e instanceof Error ? e.message : e);
				// I left this question, or chose another face meanwhile: that one is still to come.
				if (taken !== this.#taken || this.#picks[id] !== rating) return;
				const { [id]: _failed, ...rest } = this.#picks;
				this.#picks = id in taken ? { ...rest, [id]: taken[id] } : rest;
				this.error = get(t)('Your rating was not saved. Try again.');
			}
		});
	}
}
