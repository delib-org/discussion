<script lang="ts">
	import Icon, { type IconName } from './Icon.svelte';

	/** A full-width action row with a round icon (invite, new group, leave…). */
	let {
		icon,
		label,
		href,
		danger = false,
		onclick,
		submit = false,
	}: {
		icon: IconName;
		label: string;
		href?: string;
		danger?: boolean;
		onclick?: () => void;
		submit?: boolean;
	} = $props();
</script>

{#snippet inner()}
	<span class="row-button__icon"><Icon name={icon} size={22} flipInRtl={icon === 'exit'} /></span>
	<span class="row-button__label">{label}</span>
{/snippet}

{#if href}
	<a class="row-button" class:row-button--danger={danger} {href}>{@render inner()}</a>
{:else}
	<button class="row-button" class:row-button--danger={danger} type={submit ? 'submit' : 'button'} {onclick}>
		{@render inner()}
	</button>
{/if}

<style lang="scss">
	.row-button {
		display: flex;
		align-items: center;
		gap: var(--space-md);
		width: 100%;
		min-height: 64px;
		padding: var(--space-sm) var(--space-md);
		border: none;
		background: none;
		font: inherit;
		font-weight: 600;
		color: var(--text-primary);
		text-align: start;
		cursor: pointer;

		&:hover {
			text-decoration: none;
			background: var(--chat-row-hover);
		}
		&--danger {
			color: var(--critique);

			.row-button__icon {
				background: none;
				color: var(--critique);
			}
		}
	}
	.row-button__icon {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: var(--chat-unread);
		color: var(--text-inverse);
	}
</style>
