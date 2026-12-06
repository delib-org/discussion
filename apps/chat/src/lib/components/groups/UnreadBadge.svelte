<script lang="ts">
	import { tp } from '$lib/i18n';

	let { count }: { count: number } = $props();

	const MAX_SHOWN = 99;
	const label = $derived(count > MAX_SHOWN ? `${MAX_SHOWN}+` : String(count));
</script>

{#if count > 0}
	<span class="unread-badge" aria-label={$tp('{{count}} unread messages', { count })}>{label}</span>
{/if}

<style lang="scss">
	.unread-badge {
		min-width: 1.4rem;
		height: 1.4rem;
		padding: 0 0.4rem;
		border-radius: var(--radius-pill);
		background: var(--chat-unread);
		color: var(--text-inverse);
		font-size: 0.75rem;
		font-weight: 700;
		display: inline-grid;
		place-items: center;
	}
</style>
