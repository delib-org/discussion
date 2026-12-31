<script lang="ts">
	/** The menu that opens over a message: reply, react, vote, and what else I may do with it. The + opens all emojis. */
	import { onMount } from 'svelte';
	import EmojiPanel from '$lib/components/EmojiPanel.svelte';
	import { QUICK_REACTIONS } from '$lib/groups/reactions';
	import { AGREE, DISAGREE, type Vote } from '$lib/groups/votes';
	import { t } from '$lib/i18n';
	import Icon, { type IconName } from './Icon.svelte';

	let {
		anchor,
		canReact,
		mine,
		vote = 0,
		onvote,
		text,
		onreply,
		branchHref,
		onedit,
		ondelete,
		onhide,
		onreport,
		onask,
		onpick,
		onclose,
	}: {
		/** Where the message is on the screen. */
		anchor: DOMRect;
		/** False while I am suspended: then only what is left to me shows. */
		canReact: boolean;
		/** My reaction now, if any. */
		mine?: string;
		/** My vote now. */
		vote?: Vote;
		/** Agree or disagree. Missing when I may not vote on this message. */
		onvote?: (vote: Vote) => void;
		/** The message's words, for Copy. */
		text: string;
		/** Quotes this message in the box. Missing when I may not write here. */
		onreply?: () => void;
		/** Opens the replies to this message. Missing when I may not reply there. */
		branchHref?: string;
		/** Edit this message. Given only for my own. */
		onedit?: () => void;
		/** Delete this message. Given only for my own. */
		ondelete?: () => void;
		/** Hide this message. Given only to an admin, for somebody else's. */
		onhide?: () => void;
		/** Report this message to the admins. */
		onreport?: () => void;
		/** Turn this message into a question to the group. */
		onask?: () => void;
		onpick: (emoji: string) => void;
		onclose: () => void;
	} = $props();

	const EDGE_PX = 8;

	let dialog: HTMLDialogElement;
	let all = $state(false);
	// Lifting the finger that opened the bar also counts as a click here. Only a
	// press that started on the open bar's surroundings may close it.
	let pressedOutside = false;
	let width = $state(0);
	let height = $state(0);
	let screenWidth = $state(0);
	let screenHeight = $state(0);

	const fit = (value: number, size: number, screen: number) =>
		Math.max(EDGE_PX, Math.min(value, screen - size - EDGE_PX));
	const left = $derived(fit(anchor.left + anchor.width / 2 - width / 2, width, screenWidth));
	// Above the message when there is room, otherwise below it.
	const above = $derived(anchor.top - height - EDGE_PX);
	const top = $derived(fit(above >= EDGE_PX ? above : anchor.bottom + EDGE_PX, height, screenHeight));

	onMount(() => {
		// The menu itself takes the focus, so that no button looks chosen when it opens.
		dialog.tabIndex = -1;
		dialog.showModal();
		dialog.focus();
	});

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
		} catch (e) {
			console.info('[chat] message not copied:', e instanceof Error ? e.message : e);
		}
		onclose();
	}
</script>

<svelte:window bind:innerWidth={screenWidth} bind:innerHeight={screenHeight} />

{#snippet action(icon: IconName, label: string, run: () => void, danger = false)}
	<button type="button" class:picker__delete={danger} onclick={run}><Icon name={icon} size={22} />{label}</button>
{/snippet}

<dialog
	bind:this={dialog}
	bind:offsetWidth={width}
	bind:offsetHeight={height}
	class="picker"
	class:picker--all={all}
	style:left={`${left}px`}
	style:top={`${top}px`}
	aria-label={$t('More options')}
	{onclose}
	onpointerdown={(e) => (pressedOutside = e.target === dialog)}
	onclick={(e) => e.target === dialog && pressedOutside && onclose()}
>
	{#if all}
		<EmojiPanel id="all-reactions" {onpick} {onclose} />
	{:else}
		{#if onreply || branchHref}
			<div class="picker__replies">
				{#if onreply}
					<button type="button" class="picker__reply" onclick={onreply}><Icon name="reply" size={20} flipInRtl />{$t('Reply')}</button>
				{/if}
				{#if branchHref}
					<a href={branchHref}><Icon name="branch" size={20} flipInRtl />{$t('Reply in branch')}</a>
				{/if}
			</div>
		{/if}
		{#if canReact}
			<div class="picker__emojis">
				{#each QUICK_REACTIONS as emoji (emoji)}
					<button type="button" class="picker__emoji" aria-pressed={mine === emoji} onclick={() => onpick(emoji)}>{emoji}</button>
				{/each}
				<button type="button" aria-label={$t('More emojis')} title={$t('More emojis')} onclick={() => (all = true)}>
					<Icon name="plus" size={20} />
				</button>
			</div>
		{/if}
		{#if onvote}
			<div class="picker__wide">
				<button type="button" aria-pressed={vote === AGREE} onclick={() => onvote(AGREE)}>
					<Icon name="check" size={18} />{$t('I agree')}
				</button>
				<button type="button" aria-pressed={vote === DISAGREE} onclick={() => onvote(DISAGREE)}>
					<Icon name="close" size={18} />{$t('I disagree')}
				</button>
			</div>
		{/if}
		<div class="picker__actions">
			{@render action('copy', $t('Copy'), copy)}
			{#if onedit}{@render action('edit', $t('Edit'), onedit)}{/if}
			{#if onhide}{@render action('eyeOff', $t('Hide'), onhide)}{/if}
			{#if onreport}{@render action('flag', $t('Report'), onreport)}{/if}
			{#if ondelete}{@render action('trash', $t('Delete'), ondelete, true)}{/if}
		</div>
		{#if onask}
			<div class="picker__wide picker__ask">
				<button type="button" onclick={onask}><Icon name="question" size={20} />{$t('Turn into a question')}</button>
			</div>
		{/if}
	{/if}
</dialog>

<style lang="scss">
	.picker {
		position: fixed;
		inset: auto;
		width: min(22rem, calc(100vw - 16px));
		max-width: none;
		max-height: calc(100dvh - 16px);
		margin: 0;
		padding: 12px;
		border: none;
		border-radius: 24px;
		background: var(--chat-bar);
		color: var(--text-body);
		box-shadow: 0 4px 18px rgba(0, 0, 0, 0.35);
		overflow: hidden auto;
		outline: none;

		&::backdrop {
			background: transparent;
		}
		button,
		a {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 6px;
			min-width: 0;
			min-height: 44px;
			padding: 4px 8px;
			border: none;
			background: none;
			color: var(--text-body);
			font: inherit;
			font-size: 0.95rem;
			line-height: 1.15;
			cursor: pointer;

			&:hover {
				text-decoration: none;
				background: color-mix(in srgb, var(--text-body) 8%, transparent);
			}
			&:focus-visible {
				outline: 2px solid var(--chat-unread);
				outline-offset: -2px;
			}
		}
	}
	.picker--all {
		width: min(24rem, calc(100vw - 16px));
		padding: 0;
		border-radius: 16px;
	}
	.picker__replies,
	.picker__wide,
	.picker__actions {
		display: flex;
		gap: 6px;

		> :global(*) {
			flex: 1 1 0;
		}
	}
	.picker .picker__replies {
		button,
		a {
			min-height: 48px;
			border-radius: 14px;
			background: color-mix(in srgb, var(--chat-unread) 16%, transparent);
			font-weight: 600;

			&:hover {
				background: color-mix(in srgb, var(--chat-unread) 26%, transparent);
			}
		}
		.picker__reply {
			background: var(--chat-unread);
			color: var(--text-inverse);

			&:hover {
				background: color-mix(in srgb, var(--chat-unread) 88%, var(--text-body));
			}
			&:focus-visible {
				outline-color: var(--text-body);
			}
		}
	}
	.picker .picker__emojis {
		display: flex;
		margin-block: 8px;

		button {
			flex: 1 1 0;
			padding: 0;
			border-radius: 22px;
			color: var(--text-muted);
		}
		.picker__emoji {
			font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
			font-size: 1.6rem;
			line-height: 1;

			&[aria-pressed='true'] {
				background: color-mix(in srgb, var(--text-body) 14%, transparent);
			}
		}
	}
	.picker .picker__wide button {
		border: 1px solid color-mix(in srgb, var(--text-body) 18%, transparent);
		border-radius: var(--radius-pill);

		&[aria-pressed='true'] {
			border-color: var(--chat-unread);
			color: var(--chat-unread);
			font-weight: 600;
		}
	}
	.picker__actions {
		margin-top: 8px;
		padding-top: 6px;

		// Nothing to part from when Copy and Delete are all that is left to me.
		&:not(:first-child) {
			border-top: 1px solid color-mix(in srgb, var(--text-body) 12%, transparent);
		}
	}
	.picker .picker__actions button {
		flex-direction: column;
		gap: 4px;
		min-height: 56px;
		border-radius: 12px;
		font-size: 0.85rem;
	}
	.picker .picker__actions .picker__delete {
		color: var(--critique);
	}
	.picker .picker__ask {
		margin-top: 6px;

		button {
			border-color: var(--question-border);
			color: var(--question);
			font-weight: 600;
		}
	}
</style>
