<!--
  Notification bell. Shows the unread badge and toggles the notification center.
  The live listeners live in NotificationListener, mounted once by the root
  layout, so the bell can sit in any header (or none) without stopping them. This is the single
  unified bell — push opt-in lives inside the center, not as a separate control.
-->
<script lang="ts">
	import { t } from '$lib/i18n';
	import { unreadCount } from '$lib/stores/notifications';
	import NotificationCenter from './NotificationCenter.svelte';

	let open = $state(false);
	let root = $state<HTMLElement>();

	function toggle() {
		open = !open;
	}
	function close() {
		open = false;
	}

	function onWindowClick(event: MouseEvent) {
		if (open && root && !root.contains(event.target as Node)) close();
	}
	function onKey(event: KeyboardEvent) {
		if (event.key === 'Escape') close();
	}

	const badge = $derived($unreadCount > 99 ? '99+' : String($unreadCount));
</script>

<svelte:window onclick={onWindowClick} onkeydown={onKey} />

<div class="bell" bind:this={root}>
	<button
		class="bell__btn"
		class:bell__btn--active={open}
		onclick={toggle}
		aria-label={$unreadCount > 0
			? `${$t('Notifications')} (${$unreadCount})`
			: $t('Notifications')}
		aria-haspopup="dialog"
		aria-expanded={open}
		title={$t('Notifications')}
	>
		<span class="bell__icon" aria-hidden="true">🔔</span>
		{#if $unreadCount > 0}
			<span class="bell__badge">{badge}</span>
		{/if}
	</button>

	{#if open}
		<div class="bell__panel">
			<NotificationCenter onClose={close} />
		</div>
	{/if}
</div>

<style lang="scss">
	.bell {
		position: relative;
		display: inline-flex;

		&__btn {
			position: relative;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			background: transparent;
			border: none;
			cursor: pointer;
			font-size: 1.05rem;
			line-height: 1;
			color: var(--text-muted);
			padding: var(--space-xs);
			border-radius: var(--radius-sm);
			transition: color 0.15s ease;

			&:hover,
			&--active {
				color: var(--accent);
			}
		}
		&__icon {
			pointer-events: none;
		}
		&__badge {
			position: absolute;
			top: -2px;
			inset-inline-end: -2px;
			min-width: 16px;
			height: 16px;
			padding: 0 4px;
			border-radius: var(--radius-pill);
			background: var(--critique);
			color: #fff;
			font-size: 0.62rem;
			font-weight: 700;
			line-height: 16px;
			text-align: center;
			pointer-events: none;
		}

		&__panel {
			position: absolute;
			top: calc(100% + 8px);
			inset-inline-end: 0;
			z-index: 60;

			// Phones: span the screen instead of hanging off the bell's edge.
			@media (max-width: 480px) {
				position: fixed;
				top: 56px;
				inset-inline: var(--space-xs);
				display: grid;
			}
		}
	}
</style>
