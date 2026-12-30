<!-- Five faces, from "not at all" to "very much": my rating of one solution. -->
<script lang="ts">
	import { RATINGS, type Rating } from '$lib/groups/questions';
	import { t } from '$lib/i18n';

	let {
		rating,
		labelledby,
		disabled = false,
		onRate,
	}: { rating: Rating | undefined; labelledby: string; disabled?: boolean; onRate: (rating: Rating) => void } = $props();

	const MOUTHS = [
		'M16 35 Q25 25 34 35',
		'M17 33.5 Q25 28.5 33 33.5',
		'M17 32 L33 32',
		'M17 30.5 Q25 35.5 33 30.5',
		'M16 29 Q25 40 34 29',
	];
	const chosen = $derived(RATINGS.find((r) => r.value === rating));
</script>

<div class="faces" class:faces--rated={chosen} role="group" aria-labelledby={labelledby}>
	{#each RATINGS as { value, label }, i (value)}
		<button
			type="button"
			class="faces__face faces__face--{i}"
			aria-label={$t(label)}
			title={$t(label)}
			aria-pressed={value === rating}
			{disabled}
			onclick={() => onRate(value)}
		>
			<svg aria-hidden="true" viewBox="0 0 50 50">
				<circle cx="18" cy="20" r="2.4" fill="currentColor" />
				<circle cx="32" cy="20" r="2.4" fill="currentColor" />
				<path d={MOUTHS[i]} fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
			</svg>
		</button>
	{/each}
</div>
<div class="faces__words" aria-hidden="true">
	<span>{$t(RATINGS[0].label)}</span>
	<strong>{chosen ? $t(chosen.label) : ''}</strong>
	<span>{$t(RATINGS[4].label)}</span>
</div>

<style lang="scss">
	.faces {
		display: flex;
		justify-content: space-between;
		gap: var(--space-xs);
	}
	.faces__face {
		--tone: var(--c-mid);

		width: 50px;
		height: 50px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: color-mix(in srgb, var(--tone) 18%, var(--bg-card));
		color: var(--text-body);
		cursor: pointer;
		transition: background 0.15s, color 0.15s;

		&--0 {
			--tone: var(--c-low);
		}
		&--1 {
			--tone: color-mix(in srgb, var(--c-low) 80%, var(--bg-card));
		}
		&--3 {
			--tone: color-mix(in srgb, var(--c-high) 80%, var(--bg-card));
		}
		&--4 {
			--tone: var(--c-high);
		}
		.faces--rated &[aria-pressed='false'] {
			background: var(--bg-muted);
			color: var(--text-muted);
		}
		&[aria-pressed='true'] {
			background: var(--tone);
			color: var(--bg-card);
		}
		&:disabled {
			cursor: default;
		}
		&:focus-visible {
			outline: 3px solid var(--question);
			outline-offset: 2px;
		}
		svg {
			display: block;
			width: 100%;
			height: 100%;
		}
	}
	.faces__words {
		display: flex;
		justify-content: space-between;
		gap: var(--space-sm);
		font-size: 0.875rem;
		color: var(--text-muted);

		strong {
			color: var(--text-body);
		}
	}
</style>
