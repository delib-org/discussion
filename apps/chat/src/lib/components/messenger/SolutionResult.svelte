<!-- How the group rated one solution: the consensus number, and who is for and against. -->
<script lang="ts">
	import type { Statement } from '@freedi/shared-types';
	import { resultOf } from '$lib/groups/questions';
	import { t, tp } from '$lib/i18n';

	let { solution, mine, chosen = false }: { solution: Statement; mine: boolean; chosen?: boolean } = $props();

	const result = $derived(resultOf(solution));
</script>

<article class="result">
	<div class="result__top">
		<div class="result__text">
			<p dir="auto">{solution.statement}</p>
			{#if chosen}<span class="result__chosen">{$t('Accepted')}</span>{/if}
		</div>
		<div class="result__score result__score--{result.level}">
			<strong dir="ltr">{result.shown}</strong>
			<span>{$t('Agreement score')}</span>
		</div>
	</div>
	{#if result.raters > 0}
		<div class="result__bar" aria-hidden="true">
			{#if result.pro}<span class="result__pro" style:flex-grow={result.pro}></span>{/if}
			{#if result.middle}<span class="result__middle" style:flex-grow={result.middle}></span>{/if}
			{#if result.con}<span class="result__con" style:flex-grow={result.con}></span>{/if}
		</div>
	{/if}
	<p class="result__counts">
		{#if result.raters === 0}<span>{$t('No ratings yet')}</span>
		{:else}
			<span>{$tp('{{count}} for', { count: result.pro })}</span>
			<span>{$tp('{{count}} in the middle', { count: result.middle })}</span>
			<span>{$tp('{{count}} against', { count: result.con })}</span>
		{/if}
		{#if mine}<span class="result__mine">{$t('Your suggestion')}</span>{/if}
		{#if solution.editedAt}<span>{$t('edited')}</span>{/if}
		{#if result.split}<span class="result__split">{$t('Opinions are split')}</span>{/if}
	</p>
</article>

<style lang="scss">
	.result {
		display: grid;
		gap: 10px;
		padding: var(--space-md);
		border-radius: 16px;
		background: var(--bg-card);
		box-shadow: var(--shadow-card);
	}
	:global(:root[data-contrast='high']) .result {
		border: 1px solid var(--border);
	}
	.result__top {
		display: flex;
		align-items: flex-start;
		gap: 14px;
	}
	.result__text {
		flex: 1;
		min-width: 0;

		p {
			margin: 0;
			font-size: 1.125rem;
			font-weight: 600;
			line-height: 1.35;
			overflow-wrap: anywhere;
		}
	}
	.result__chosen {
		display: inline-block;
		margin-top: 6px;
		padding: 3px 12px;
		border-radius: 12px;
		background: var(--chat-unread);
		color: var(--text-inverse);
		font-size: 0.875rem;
	}
	.result__score {
		flex: none;
		display: grid;
		justify-items: center;
		gap: 2px;
		font-size: 0.8125rem;
		color: var(--text-muted);

		strong {
			font: 600 1.55rem/1 var(--font-label);
		}
		&--high strong {
			color: var(--c-high);
		}
		&--mid strong {
			color: var(--c-mid);
		}
		&--low strong {
			color: var(--c-low);
		}
	}
	.result__bar {
		display: flex;
		gap: 2px;
		height: 10px;
		overflow: hidden;
		border-radius: 5px;

		span {
			flex-basis: 0;
		}
	}
	.result__pro {
		background: var(--c-high);
	}
	.result__middle {
		background: var(--border-strong);
	}
	.result__con {
		background: var(--c-low);
	}
	.result__counts {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		margin: 0;
		font-size: 0.875rem;
		color: var(--text-muted);
	}
	.result__mine {
		font-weight: 700;
		color: var(--question);
	}
	.result__split {
		font-weight: 700;
		color: var(--critique);
	}
</style>
