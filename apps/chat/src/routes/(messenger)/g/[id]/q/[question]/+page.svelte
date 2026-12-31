<!--
  One question to the group. First everybody rates the solutions, in an order of
  their own and without seeing the others' opinions; then the results open.
  Spec: docs/ia/chat-groups-communities.md §22.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Statement } from '@freedi/shared-types';
	import type { PageData } from './$types';
	import { lang, t, tp } from '$lib/i18n';
	import { untilTime } from '$lib/groups/dates';
	import { endWhenDue } from '$lib/groups/whenDue';
	import { updateScreen } from '$lib/screens';
	import { isAnnouncements, isGroupQuestion } from '$lib/groups/model';
	import {
		MAX_SOLUTION_LENGTH,
		TOP_COUNTS,
		byConsensus,
		decisionOf,
		inRandomOrder,
		mayDelete,
		mayOpenResults,
		maySeeResult,
		raterCountOf,
		resultOf,
		timerOf,
		toRate,
	} from '$lib/groups/questions';
	import { subscribeToSolutions } from '$lib/groups/realtimeGroup';
	import { SolutionRatings } from '$lib/groups/solutionRatings.svelte';
	import { watchGroups } from '$lib/groups/watchGroups';
	import Icon from '$lib/components/messenger/Icon.svelte';
	import DeleteQuestion from '$lib/components/messenger/DeleteQuestion.svelte';
	import FaceRating from '$lib/components/messenger/FaceRating.svelte';
	import SolutionResult from '$lib/components/messenger/SolutionResult.svelte';
	import SuspendedNote from '$lib/components/messenger/SuspendedNote.svelte';

	let { data }: { data: PageData } = $props();

	type View = 'rate' | 'results' | 'choose' | 'write' | 'timer';

	let live = $state.raw<Statement[] | null>(null);
	let liveQuestion = $state.raw<Statement | null>(null);
	let view = $state<View>('rate');
	/** My solution that is being changed; null while a new one is written. */
	let editing = $state<Statement | null>(null);
	let draft = $state('');
	let several = $state(false);
	let picked = $state<string[]>([]);
	/** "Reopen" was pressed and waits for a second press: it takes the result away for everybody. */
	let reopening = $state(false);
	let busy = $state(false);
	let error = $state('');
	/** What was there when the screen opened: only that is in random order. */
	let early = $state.raw<ReadonlySet<string>>(new Set());
	let titleEl: HTMLHeadingElement | undefined = $state();
	const ratings = new SolutionRatings(() => data.myRatings);

	const groupId = $derived(data.group.statementId);
	const questionId = $derived(data.question.statementId);
	const accessScope = $derived(data.group.accessScope);
	const groupName = $derived(isAnnouncements(data.group) ? $t('Announcements') : data.group.statement);
	const question = $derived(liveQuestion?.statementId === questionId ? liveQuestion : data.question);
	const solutions = $derived(live ?? data.solutions);
	const decision = $derived(decisionOf(question));
	const timer = $derived(decision ? null : timerOf(question));
	const timerAt = $derived(timer?.at);
	const chosenIds = $derived(new Set(decision?.chosen.map((c) => c.id)));
	const raters = $derived(raterCountOf(question));

	const mine = $derived(ratings.mine);
	const inMyOrder = $derived(inRandomOrder(solutions, data.uid, early));
	const others = $derived(toRate(solutions, data.uid));
	const left = $derived(others.filter((s) => !(s.statementId in mine)).length);
	const rated = $derived(others.length - left);
	const resultsOpen = $derived(mayOpenResults(solutions, data.uid, mine));
	/** Best first. While the discussion is open, only what I rated or suggested. */
	const ranked = $derived(byConsensus(decision ? solutions : solutions.filter((s) => maySeeResult(s, data.uid, mine))));
	/** One that was taken away meanwhile is not chosen any more. */
	const pickedNow = $derived(picked.filter((id) => solutions.some((s) => s.statementId === id)));

	/** Once it ended there is only one thing to see, whatever I was doing. */
	const shown = $derived<View>(decision ? 'results' : view === 'results' && !resultsOpen ? 'rate' : view);

	$effect(() => {
		const id = questionId;
		live = null;
		liveQuestion = null;
		// "End the discussion" on the card in the chat leads here.
		view = untrack(() => page.url.searchParams.has('end') && data.mayDecide && data.solutions.length > 0) ? 'choose' : 'rate';
		editing = null;
		draft = '';
		picked = [];
		several = false;
		reopening = false;
		error = '';
		// Only a move to another question starts over, not new data for this one.
		early = new Set(untrack(() => data.solutions).map((s) => s.statementId));
		ratings.reset();
		const stopSolutions = subscribeToSolutions({ statementId: id, accessScope }, (next) => {
			live = next;
			updateScreen(`q/${id}`, (screen) => ({ ...screen, solutions: next }));
		});
		const stopQuestion = watchGroups([id], (_, next) => {
			if (!next) return;
			// Whoever asked deleted it.
			if (!isGroupQuestion(next)) return void goto(`/g/${groupId}`, { replaceState: true });
			liveQuestion = next;
			updateScreen(`q/${id}`, (screen) => ({ ...screen, question: next }));
		});

		return () => {
			stopSolutions();
			stopQuestion();
		};
	});

	$effect(() => (timerAt === undefined ? undefined : endWhenDue(timerAt)));

	const HOUR_MS = 3_600_000;
	const TIMES = [
		{ label: 'In an hour', ms: HOUR_MS },
		{ label: 'In a day', ms: 24 * HOUR_MS },
		{ label: 'In 3 days', ms: 72 * HOUR_MS },
		{ label: 'In a week', ms: 168 * HOUR_MS },
	];
	/** As a date field writes it: local time, to the minute. */
	let endsAt = $state('');
	let top = $state(1);
	const endsAtMs = $derived(endsAt ? new Date(endsAt).getTime() : NaN);

	const toField = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

	function openTimer() {
		endsAt = toField(timer?.at ?? Date.now() + 24 * HOUR_MS);
		top = timer?.top ?? 1;
		void show('timer');
	}

	/** The buttons of the last view are gone: the keyboard and the screen reader start again at the top. */
	async function show(next: View) {
		view = next;
		reopening = false;
		error = '';
		await tick();
		// The text box takes the focus by itself.
		if (next !== 'write') titleEl?.focus({ preventScroll: true });
		document.querySelector('.question__body')?.scrollTo({ top: 0 });
	}

	function write(solution: Statement | null) {
		editing = solution;
		draft = solution?.statement ?? '';
		void show('write');
	}

	function chooseOne() {
		several = false;
		picked = pickedNow.slice(0, 1);
	}

	function pick(id: string) {
		if (!several) picked = [id];
		else picked = pickedNow.includes(id) ? pickedNow.filter((p) => p !== id) : [...pickedNow, id];
	}

	/** What was chosen stays marked, for whoever only wants to change a part of it. */
	const submitReopen: SubmitFunction = (input) => {
		const before = decision?.chosen.map((c) => c.id) ?? [];
		picked = before;
		several = before.length > 1;

		return submit('results')(input);
	};

	const submit =
		(next: View): SubmitFunction =>
		({ cancel }) => {
			if (busy) return cancel();
			busy = true;
			error = '';

			return async ({ result, update }) => {
				busy = false;
				if (result.type === 'success') {
					await update({ reset: false });
					await show(next);
				} else if (result.type === 'failure') error = $t(String(result.data?.error ?? 'Failed to save'));
				else error = $t('Failed to save');
			};
		};
</script>

<svelte:head>
	<title>{question.statement}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<header class="question__head">
	<div class="question__top">
		<a class="question__back" href={`/g/${groupId}`}>
			<Icon name="back" flipInRtl />
			<span>{groupName}</span>
		</a>
		{#if data.canPost && mayDelete(question, solutions, data.uid)}
			<DeleteQuestion {groupId} {questionId} hasSolutions={solutions.length > 0} ondeleted={() => goto(`/g/${groupId}`, { replaceState: true })} />
		{/if}
	</div>
	<h1 bind:this={titleEl} tabindex="-1" dir="auto">{question.statement}</h1>
	{#if timer}
		<p class="question__timer">
			<Icon name="clock" size={18} />
			<span>{$tp('Ends {{time}}', { time: untilTime(timer.at, $lang) })}. {timer.top === 1 ? $t('The top solution will be accepted') : $tp('The top {{count}} solutions will be accepted', { count: timer.top })}</span>
		</p>
	{/if}
	{#if !decision && (shown === 'rate' || shown === 'results')}
		<div class="question__switch" role="group" aria-label={$t('What to show')}>
			<button type="button" aria-pressed={shown === 'rate'} onclick={() => (view = 'rate')}>{$t('Rating')}</button>
			<button type="button" aria-pressed={shown === 'results'} disabled={!resultsOpen} onclick={() => (view = 'results')}>{$t('Results')}</button>
		</div>
	{/if}
</header>

<main class="question__body">
	{#if ratings.error}<p class="question__error" role="alert">{ratings.error}</p>{/if}

	{#if shown === 'rate'}
		<p class="question__hint">
			{#if solutions.length === 0}{$t('No solutions yet. Suggest the first one.')}
			{:else if others.length === 0}{$t('Only your suggestions are here so far. Others can rate them.')}
			{:else if !data.canRate}{$t('Only members of the group can rate')}
			{:else if rated === 0}{$t('The order is random. The results open after your first rating')}
			{:else if left === 0}{$t('You rated all the solutions. You can change a rating at any time')}
			{:else}{$tp('You rated {{done}} of {{all}}. The order is random', { done: rated, all: others.length })}{/if}
		</p>
		{#each inMyOrder as solution (solution.statementId)}
			{@const own = solution.creatorId === data.uid}
			{@const textId = `s-${solution.statementId}`}
			<article class="solution">
				<p class="solution__text" id={textId} dir="auto">{solution.statement}</p>
				{#if own}
					<div class="solution__own">
						<span>{$t('Your suggestion')}{#if solution.editedAt}{` · ${$t('edited')}`}{/if}</span>
						{#if data.canPost}
							<button type="button" class="btn btn--sky" onclick={() => write(solution)}><Icon name="edit" size={18} />{$t('Edit')}</button>
						{/if}
					</div>
				{:else if solution.editedAt}<span class="solution__edited">{$t('edited')}</span>{/if}
				<FaceRating
					rating={mine[solution.statementId]}
					labelledby={textId}
					disabled={!data.canRate}
					onRate={(rating) => ratings.rate(groupId, questionId, solution, rating)}
				/>
			</article>
		{/each}
	{:else if shown === 'results'}
		<p class="question__hint">
			{#if !decision}{$t('Sorted by the consensus in the group')}
			{:else if raters === 1}{$t('The discussion has ended. 1 member rated')}
			{:else}{$tp('The discussion has ended. {{count}} members rated', { count: raters })}{/if}
		</p>
		{#each ranked as solution (solution.statementId)}
			<SolutionResult {solution} mine={solution.creatorId === data.uid} chosen={chosenIds.has(solution.statementId)} />
		{/each}
		{#if !decision && left > 0}
			<section class="question__left">
				<p>
					{left === 1
						? $t('One more solution waits for your rating. Its result will show after you rate it')
						: $tp('{{count}} more solutions wait for your rating. Their results will show after you rate them', { count: left })}
				</p>
				<button type="button" class="btn btn--sky" onclick={() => show('rate')}>{$t('Keep rating')}</button>
			</section>
		{/if}
	{:else if shown === 'choose'}
		<div class="choose__how" role="group" aria-label={$t('How many solutions to choose')}>
			<button type="button" aria-pressed={!several} onclick={chooseOne}>{$t('One solution')}</button>
			<button type="button" aria-pressed={several} onclick={() => (several = true)}>{$t('Several solutions')}</button>
		</div>
		<p class="question__hint">{several ? $t('Mark all the solutions that are accepted') : $t('Mark the solution that is accepted')}</p>
		{#each byConsensus(solutions) as solution (solution.statementId)}
			{@const result = resultOf(solution)}
			{@const isPicked = pickedNow.includes(solution.statementId)}
			<button type="button" class="choose__solution" aria-pressed={isPicked} onclick={() => pick(solution.statementId)}>
				<span class="choose__mark" aria-hidden="true">{#if isPicked}<Icon name="check" size={18} />{/if}</span>
				<span class="choose__text" dir="auto">{solution.statement}</span>
				<span class="choose__score choose__score--{result.level}" dir="ltr">{result.shown}</span>
			</button>
		{/each}
	{:else if shown === 'timer'}
		<form id="set-timer" class="timer" method="POST" action="?/timer" use:enhance={submit('rate')}>
			<fieldset>
				<legend>{$t('When will the discussion end?')}</legend>
				<div class="timer__times">
					{#each TIMES as { label, ms } (ms)}
						<button type="button" class="btn" onclick={() => (endsAt = toField(Date.now() + ms))}>{$t(label)}</button>
					{/each}
				</div>
				<input type="datetime-local" required aria-label={$t('Date and time')} bind:value={endsAt} />
				<input type="hidden" name="at" value={Number.isFinite(endsAtMs) ? endsAtMs : ''} />
			</fieldset>
			<fieldset>
				<legend>{$t('How many solutions will be accepted?')}</legend>
				<div class="timer__top">
					{#each TOP_COUNTS as count (count)}
						<label><input type="radio" name="top" value={count} bind:group={top} />{count === 1 ? $t('The top solution') : $tp('The top {{count}} solutions', { count })}</label>
					{/each}
				</div>
			</fieldset>
			<p class="question__note">{$t('When the time comes, the solutions with the highest consensus are accepted and the group is told. Without solutions, the discussion stays open.')}</p>
		</form>
	{:else}
		<form id="write-solution" method="POST" action={editing ? '?/edit' : '?/suggest'} use:enhance={submit('rate')}>
			<label for="solution-text">{editing ? $t('Edit your suggestion') : $t('Your solution')}</label>
			<!-- svelte-ignore a11y_autofocus -->
			<textarea id="solution-text" name="text" rows="5" maxlength={MAX_SOLUTION_LENGTH} required dir="auto" autofocus bind:value={draft}></textarea>
			{#if editing}<input type="hidden" name="solutionId" value={editing.statementId} />{/if}
			<p class="question__note">
				{editing
					? $t('Ratings that were given are kept. Everybody sees that it was edited, and can change their rating.')
					: $t('One idea in each solution is easier to rate. You can edit it until the discussion ends.')}
			</p>
		</form>
	{/if}
</main>

<footer class="question__foot">
	<SuspendedNote suspended={data.suspended} placeIds={[groupId, data.group.parentId]} />
	{#if error}<p class="question__error" role="alert">{error}</p>{/if}
	{#if decision && reopening}
		<p class="question__only">{$t('The result will be removed from the chat, and everybody can suggest and rate again. The ratings are kept.')}</p>
		<form method="POST" action="?/reopen" class="question__two" use:enhance={submitReopen}>
			<button class="btn btn--wide btn--full" disabled={busy}>{$t('Reopen the discussion')}</button>
			<button type="button" class="btn btn--wide" onclick={() => show('results')}>{$t('Cancel')}</button>
		</form>
	{:else if decision && data.mayDecide}
		<div class="question__two">
			<a class="btn btn--wide" href={`/g/${groupId}`}>{$t('Back to the group')}</a>
			<button type="button" class="btn btn--wide" onclick={() => (reopening = true)}>{$t('Reopen the discussion')}</button>
		</div>
	{:else if decision}
		<a class="btn btn--wide" href={`/g/${groupId}`}>{$t('Back to the group')}</a>
	{:else if shown === 'write'}
		<div class="question__two">
			<button class="btn btn--wide btn--full" form="write-solution" disabled={busy || !draft.trim()}>{editing ? $t('Save changes') : $t('Add the solution')}</button>
			<button type="button" class="btn btn--wide" onclick={() => show('rate')}>{$t('Cancel')}</button>
		</div>
	{:else if shown === 'choose'}
		<form method="POST" action="?/decide" class="question__two" use:enhance={submit('results')}>
			{#each pickedNow as id (id)}<input type="hidden" name="solutionId" value={id} />{/each}
			<button class="btn btn--wide btn--full" disabled={busy || pickedNow.length === 0}>{$t('End and tell the group')}</button>
			<button type="button" class="btn btn--wide" onclick={() => show('results')}>{$t('Cancel')}</button>
		</form>
	{:else if shown === 'timer'}
		<div class="question__two">
			<button class="btn btn--wide btn--full" form="set-timer" disabled={busy || !Number.isFinite(endsAtMs)}>{$t('Set the timer')}</button>
			<button type="button" class="btn btn--wide" onclick={() => show('rate')}>{$t('Cancel')}</button>
		</div>
		{#if timer}
			<form method="POST" action="?/timer" use:enhance={submit('rate')}>
				<button class="btn btn--wide btn--row" disabled={busy}>{$t('Turn off the timer')}</button>
			</form>
		{/if}
	{:else}
		{#if data.canPost && shown === 'rate'}
			<button type="button" class="btn btn--wide" onclick={() => write(null)}>{$t('Suggest my own solution')}</button>
		{/if}
		{#if data.mayDecide}
			<div class="question__two">
				<button type="button" class="btn btn--wide btn--full" disabled={solutions.length === 0} onclick={() => show('choose')}>{$t('End the discussion')}</button>
				<button type="button" class="btn btn--wide" onclick={openTimer}><Icon name="clock" size={20} />{timer ? $t('Change the timer') : $t('End automatically')}</button>
			</div>
			<p class="question__only">{$t('Only the person who asked and admins see these buttons')}</p>
		{/if}
	{/if}
</footer>

<style lang="scss">
	.question__head,
	.question__foot {
		display: grid;
		gap: 10px;
		padding: var(--space-sm) var(--space-md) 14px;
		background: var(--chat-bar);

		> * {
			width: 100%;
			max-width: 40rem;
			margin-inline: auto;
			box-sizing: border-box;
		}
	}
	.question__head {
		border-bottom: 1px solid var(--chat-divider);

		h1 {
			margin-block: 0;
			font-family: var(--font-display);
			font-size: 1.875rem;
			font-weight: 400;
			line-height: 1.12;
			overflow-wrap: anywhere;

			&:focus {
				outline: none;
			}
		}
	}
	.question__top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-md);
	}
	.question__back {
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		color: var(--text-muted);
		font-size: 0.9rem;
		text-decoration: none;

		span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
	.question__timer {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		margin-block: 0;
		color: var(--question);
		font-size: 0.94rem;
		font-weight: 600;
	}
	.timer {
		display: grid;
		gap: var(--space-lg);

		fieldset {
			display: grid;
			gap: 12px;
			margin: 0;
			padding: 0;
			border: none;
		}
		legend {
			margin-bottom: 10px;
			padding: 0;
			font-size: 1.1rem;
			font-weight: 600;
		}
		input[type='datetime-local'] {
			box-sizing: border-box;
			width: 100%;
			min-height: 50px;
			padding: 0 14px;
			border: 1px solid var(--border-strong);
			border-radius: 14px;
			background: var(--bg-card);
			color: var(--text-body);
			font: inherit;
		}
		label {
			display: flex;
			align-items: center;
			gap: 10px;
			min-height: 44px;
			cursor: pointer;
		}
		input[type='radio'] {
			width: 20px;
			height: 20px;
			accent-color: var(--accent);
		}
	}
	.timer__times {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.question__switch {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		padding: 4px;
		border-radius: 24px;
		background: var(--bg-muted);

		button {
			min-height: 44px;
			border: 1px solid transparent;
			border-radius: 20px;
			background: none;
			color: var(--text-body);
			font: inherit;
			font-weight: 600;
			cursor: pointer;

			&[aria-pressed='true'] {
				border-color: var(--border);
				background: var(--bg-card);
			}
			&:disabled {
				color: var(--text-muted);
				cursor: default;
			}
		}
	}
	.question__body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 14px var(--space-md);
		background: var(--bg-page);

		> :global(*) {
			flex: none;
			width: 100%;
			max-width: 40rem;
			margin-inline: auto;
			box-sizing: border-box;
		}
	}
	.question__hint,
	.question__note,
	.question__only {
		margin-block: 0;
		color: var(--text-muted);
		font-size: 0.94rem;
	}
	.question__only {
		text-align: center;
		font-size: 0.8125rem;
	}
	.question__error {
		margin-block: 0;
		color: var(--critique);
	}
	.question__left {
		display: grid;
		justify-items: start;
		gap: 10px;
		padding: 14px var(--space-md);
		border: 1px dashed var(--border-strong);
		border-radius: 16px;

		p {
			margin: 0;
		}
	}
	.question__foot {
		padding-block: 12px calc(16px + env(safe-area-inset-bottom));
		border-top: 1px solid var(--chat-divider);

		&:empty {
			display: none;
		}
	}
	.question__two {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}

	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-sm);
		min-height: 44px;
		padding: 0 18px;
		border: 1px solid var(--accent);
		border-radius: 25px;
		background: none;
		color: var(--accent-2);
		font: inherit;
		font-weight: 600;
		text-align: center;
		text-decoration: none;
		cursor: pointer;

		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
		&--row {
			width: 100%;
		}
		&--wide {
			min-height: 50px;
			font-size: 1.0625rem;
		}
		&--full {
			border-color: transparent;
			background: var(--accent-dark);
			color: var(--text-inverse);
		}
		&--sky {
			border-color: var(--question);
			color: var(--question);
		}
		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
	}
	button:focus-visible,
	a:focus-visible {
		outline: 3px solid var(--question);
		outline-offset: 2px;
	}

	.solution {
		display: grid;
		gap: 12px;
		padding: var(--space-md);
		border-radius: 16px;
		background: var(--bg-card);
		box-shadow: var(--shadow-card);
	}
	:global(:root[data-contrast='high']) .solution {
		border: 1px solid var(--border);
	}
	.solution__text {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.solution__own {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-sm);
		color: var(--text-muted);
	}
	.solution__edited {
		font-size: 0.875rem;
		color: var(--text-muted);
	}

	.choose__how {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;

		button {
			min-height: 52px;
			border-radius: 14px;
			font-size: 1.0625rem;
			text-align: center;
		}
	}
	.choose__how button,
	.choose__solution {
		border: 2px solid var(--border);
		background: var(--bg-card);
		color: var(--text-body);
		font: inherit;
		font-weight: 600;
		cursor: pointer;

		&[aria-pressed='true'] {
			border-color: var(--accent);
			background: var(--strengthen-soft);
		}
	}
	.choose__solution {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 72px;
		padding: 12px 14px;
		border-radius: 16px;
		text-align: start;
	}
	.choose__mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		box-sizing: border-box;
		border: 2px solid var(--c-high);
		border-radius: 50%;
		color: var(--bg-card);

		[aria-pressed='true'] > & {
			background: var(--c-high);
		}
	}
	.choose__text {
		flex: 1;
		min-width: 0;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.choose__score {
		font-family: var(--font-label);
		font-size: 1.125rem;

		&--high {
			color: var(--c-high);
		}
		&--mid {
			color: var(--c-mid);
		}
		&--low {
			color: var(--c-low);
		}
	}

	#write-solution {
		display: grid;
		gap: 12px;

		label {
			font-size: 1.125rem;
			font-weight: 600;
		}
		textarea {
			box-sizing: border-box;
			width: 100%;
			padding: 14px var(--space-md);
			border: 2px solid var(--question);
			border-radius: 16px;
			background: var(--bg-card);
			color: var(--text-body);
			font: inherit;
			font-size: 1.125rem;
			font-weight: 600;
			line-height: 1.4;
			resize: none;
		}
	}
</style>
