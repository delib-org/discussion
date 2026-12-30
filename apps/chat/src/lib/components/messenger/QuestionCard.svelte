<!--
  A question to the group, in its place among the messages. While it is open it
  calls to rate; once it ended, the card itself says what was decided.
-->
<script lang="ts">
	import type { Statement } from '@freedi/shared-types';
	import { t, tp } from '$lib/i18n';
	import { decisionOf, othersSolutionCountOf, raterCountOf, solutionCountOf } from '$lib/groups/questions';
	import DeleteQuestion from './DeleteQuestion.svelte';
	import ChosenSolutions from './ChosenSolutions.svelte';

	let {
		question,
		mine,
		canDelete = false,
		href,
	}: {
		question: Statement;
		mine: boolean;
		/** I may write here. The card itself looks whether it is mine and nobody else suggested anything. */
		canDelete?: boolean;
		href: string;
	} = $props();

	const decision = $derived(decisionOf(question));
	const solutions = $derived(solutionCountOf(question));
	const raters = $derived(raterCountOf(question));
	const name = $derived(question.creator?.displayName ?? '');
	const titleId = $derived(`q-${question.statementId}`);
	const ratedText = $derived(raters === 1 ? $t('1 member rated') : $tp('{{count}} members rated', { count: raters }));
</script>

<article id={`m-${question.statementId}`} class="question-card" class:question-card--ended={decision} aria-labelledby={titleId}>
	<div class="question-card__head">
		<p class="question-card__meta">
			<span class="question-card__asker">{mine ? $t('You asked the group') : $tp('{{name}} asked the group', { name })}</span>
			<span>{decision ? $t('Discussion ended') : $t('Still open')}</span>
		</p>
		<h2 id={titleId} dir="auto">{question.statement}</h2>
		{#if !decision}
			<p class="question-card__count">
				{#if solutions === 0}{$t('No solutions yet')}
				{:else}
					{solutions === 1 ? $t('1 solution') : $tp('{{count}} solutions', { count: solutions })}{#if raters > 0}{` · ${ratedText}`}{/if}
				{/if}
			</p>
			<a class="question-card__go" {href}>{solutions === 0 ? $t('Suggest a solution') : $t('Rate the solutions')}</a>
		{/if}
	</div>
	{#if decision}
		<div class="question-card__decided">
			<h3>{$t('What was decided')}</h3>
			<ChosenSolutions chosen={decision.chosen} />
		</div>
		<div class="question-card__foot">
			<span>{ratedText}</span>
			<a {href}>{$t('Open the discussion')}</a>
		</div>
	{/if}
	{#if canDelete && mine && othersSolutionCountOf(question) === 0}
		<div class="question-card__delete">
			<DeleteQuestion groupId={question.parentId} questionId={question.statementId} hasSolutions={solutions > 0} />
		</div>
	{/if}
</article>

<style lang="scss">
	.question-card {
		width: min(100% - 2 * var(--space-md), 34rem);
		margin: var(--space-md) auto;
		overflow: hidden;
		border: 1px solid var(--question-border);
		border-radius: 18px;
		background: var(--bg-card);
		color: var(--text-body);

		&--ended {
			border-color: var(--strengthen-border);
		}
	}
	.question-card__head {
		display: grid;
		gap: 10px;
		padding: var(--space-md) 18px;
	}
	.question-card__meta,
	.question-card__count {
		margin: 0;
		color: var(--text-muted);
	}
	.question-card__meta {
		display: flex;
		justify-content: space-between;
		gap: var(--space-sm);
		font-size: 0.875rem;
	}
	.question-card__asker {
		font-weight: 600;
		color: var(--question);
		overflow-wrap: anywhere;
	}
	h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.75rem;
		font-weight: 400;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}
	.question-card__go {
		display: grid;
		place-items: center;
		min-height: 48px;
		border-radius: 24px;
		background: var(--question);
		color: var(--bg-card);
		font-size: 1.0625rem;
		font-weight: 600;
		text-decoration: none;
	}
	.question-card__delete {
		display: grid;
		justify-items: center;
		border-top: 1px solid var(--chat-divider);
	}
	.question-card__decided {
		display: grid;
		gap: 10px;
		padding: 14px 18px var(--space-md);
		background: var(--strengthen-soft);

		h3 {
			margin: 0;
			font-size: 1rem;
			font-weight: 700;
			color: var(--accent-2);
		}
	}
	.question-card__foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-sm);
		padding: 6px 18px;
		font-size: 0.875rem;
		color: var(--text-muted);

		a {
			display: grid;
			place-items: center;
			min-height: 44px;
			font-size: 1rem;
			font-weight: 700;
			color: var(--question);
		}
	}
	a:focus-visible {
		outline: 3px solid var(--question);
		outline-offset: 2px;
	}
</style>
