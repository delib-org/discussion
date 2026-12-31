<script lang="ts">
	import type { Snippet } from 'svelte';
	import { desktop, waitingForBrowser } from '$lib/desktop';
	import { t } from '$lib/i18n';

	/** One centred message with one main button: sign in, accept an invite. */
	let {
		title,
		text,
		action,
		busy = false,
		error = '',
		onclick,
		children,
	}: {
		title: string;
		text: string;
		action: string;
		busy?: boolean;
		error?: string;
		onclick: () => void;
		children?: Snippet;
	} = $props();
</script>

<main class="welcome">
	<section class="welcome__card">
		<img class="welcome__logo" src="/icons/wizcol-chat.svg?v=discussion1" alt="" width="72" height="72" />
		<h2>{title}</h2>
		{#if $waitingForBrowser}
			<!-- Whoever closed the browser page can open it again. -->
			<p class="muted" role="status">{$t('Finish signing in in your browser, then come back here.')}</p>
			<button class="primary-btn welcome__btn" onclick={() => void desktop()?.signIn()}>
				{$t('Open the browser again')}
			</button>
		{:else}
			<p class="muted">{text}</p>
			<button class="primary-btn welcome__btn" {onclick} disabled={busy}>{action}</button>
		{/if}
		{#if error}<p class="welcome__error" role="alert">{error}</p>{/if}
		{@render children?.()}
	</section>
</main>

<style lang="scss">
	.welcome__logo {
		border-radius: 22%;
	}
	.welcome {
		flex: 1;
		display: grid;
		place-items: center;
		padding: var(--space-lg) var(--space-md);
		background: var(--chat-wallpaper);
	}
	.welcome__card {
		width: min(100%, 380px);
		display: grid;
		justify-items: center;
		gap: var(--space-sm);
		padding: var(--space-xl) var(--space-lg);
		border-radius: var(--radius-md);
		background: var(--chat-bar);
		box-shadow: var(--bubble-shadow);
		text-align: center;

		p {
			margin: 0;
		}
	}
	.welcome__btn {
		width: 100%;
		margin: var(--space-md) 0 var(--space-sm);
	}
	.welcome__error {
		color: var(--critique);
	}
</style>
