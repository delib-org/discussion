<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import type { Statement } from '@freedi/shared-types';
	import type { ActionData, PageData } from './$types';
	import { t } from '$lib/i18n';
	import Avatar from '$lib/components/Avatar.svelte';
	import GroupIcon from '$lib/components/groups/GroupIcon.svelte';
	import InviteLink from '$lib/components/groups/InviteLink.svelte';
	import JoinRequests from '$lib/components/groups/JoinRequests.svelte';
	import { subscribeToGroupMessages } from '$lib/groups/realtimeGroup';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const SEEN_DEBOUNCE_MS = 2000;

	let live = $state<Statement[] | null>(null);
	let replyTo = $state<Statement | null>(null);
	let text = $state('');
	let sending = $state(false);
	let listEl: HTMLOListElement | undefined = $state();
	let inputEl: HTMLTextAreaElement | undefined = $state();

	const messages = $derived(live ?? data.messages);
	const groupName = $derived(data.isAnnouncements ? $t('Announcements') : data.group.statement);
	const isMember = $derived(
		data.role === 'admin' || data.role === 'member' || data.role === 'statement-creator',
	);

	async function scrollToEnd() {
		await tick();
		listEl?.lastElementChild?.scrollIntoView({ block: 'end' });
	}

	let seenTimer: ReturnType<typeof setTimeout> | undefined;
	function reportSeen() {
		clearTimeout(seenTimer);
		seenTimer = setTimeout(() => {
			fetch('?/seen', { method: 'POST', body: new FormData(), headers: { 'x-sveltekit-action': 'true' } }).catch(() => {
				/* best effort: the next visit marks it seen anyway */
			});
		}, SEEN_DEBOUNCE_MS);
	}

	// Re-subscribe whenever the group or the right to read it changes: SvelteKit
	// reuses this component between /g/<id> pages, and joining flips canRead in place.
	const groupId = $derived(data.group.statementId);
	const accessScope = $derived(data.group.accessScope);
	const readable = $derived(data.canRead);

	$effect(() => {
		live = null;
		replyTo = null;
		scrollToEnd();
		if (!readable) return;

		let first = true;
		const stop = subscribeToGroupMessages({ statementId: groupId, accessScope }, (next) => {
			live = next;
			scrollToEnd();
			if (!first) reportSeen();
			first = false;
		});

		return () => {
			stop();
			clearTimeout(seenTimer);
		};
	});

	function startReply(message: Statement) {
		replyTo = message;
		inputEl?.focus();
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			(e.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
		}
	}

	function timeOf(ms: number): string {
		return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	}
</script>

<svelte:head>
	<title>{groupName}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page group">
	<header class="group__header">
		<a class="group__back" href={`/c/${data.community.statementId}`} aria-label={$t('Back to community')}>←</a>
		<GroupIcon name={data.group.statement} announcements={data.isAnnouncements} size={40} />
		<div class="group__titles">
			<h1>{groupName}</h1>
			<a class="group__community" href={`/c/${data.community.statementId}`}>{data.community.statement}</a>
		</div>
		{#if isMember}<InviteLink />{/if}
	</header>

	{#if form && 'error' in form && form.error}<p class="group__error" role="alert">{form.error}</p>{/if}

	{#if data.isAdmin}<JoinRequests waiting={data.waiting} />{/if}

	{#if !data.canRead}
		<section class="group__gate">
			{#if data.role === 'waiting'}
				<p>{$t('Your request to join is waiting for an admin.')}</p>
			{:else}
				<p>{$t('Only members can read this group.')}</p>
				<form method="POST" action="?/join" use:enhance>
					<button class="group__primary">
						{data.policy === 'approval' ? $t('Ask to join') : $t('Join group')}
					</button>
				</form>
			{/if}
		</section>
	{:else}
		<ol class="group__messages" bind:this={listEl} aria-live="polite">
			{#each messages as message (message.statementId)}
				{@const mine = message.creatorId === data.uid}
				<li class="message" class:message--mine={mine}>
					{#if !mine}
						<Avatar name={message.creator?.displayName} photoURL={message.creator?.photoURL ?? null} size={28} />
					{/if}
					<div class="message__bubble">
						{#if !mine}<span class="message__author">{message.creator?.displayName}</span>{/if}
						{#if message.replyTo}
							<span class="message__quote">
								<strong>{message.replyTo.creatorDisplayName}</strong>
								{message.replyTo.statement}
							</span>
						{/if}
						<span class="message__text">{message.statement}</span>
						<span class="message__footer">
							<span class="message__time">{timeOf(message.createdAt)}</span>
							{#if data.canPost}
								<button type="button" class="message__reply" onclick={() => startReply(message)}>
									{$t('Reply')}
								</button>
							{/if}
						</span>
					</div>
				</li>
			{:else}
				<li class="group__empty muted">{$t('No messages yet. Say hello.')}</li>
			{/each}
		</ol>

		{#if data.canPost}
			<form
				method="POST"
				action="?/send"
				class="composer"
				use:enhance={() => {
					sending = true;

					return async ({ result, update }) => {
						sending = false;
						if (result.type === 'success') {
							text = '';
							replyTo = null;
							// Show the server's fresh list now; the live listener takes over on its next snapshot.
							live = null;
						}
						await update({ reset: false });
						scrollToEnd();
					};
				}}
			>
				{#if replyTo}
					<div class="composer__reply">
						<span><strong>{replyTo.creator?.displayName}</strong> {replyTo.statement}</span>
						<button type="button" onclick={() => (replyTo = null)} aria-label={$t('Cancel reply')}>✕</button>
					</div>
					<input type="hidden" name="replyTo" value={replyTo.statementId} />
				{/if}
				<div class="composer__row">
					<textarea
						bind:this={inputEl}
						bind:value={text}
						name="text"
						rows="1"
						maxlength="4000"
						required
						placeholder={$t('Write a message')}
						aria-label={$t('Message')}
						onkeydown={onKeydown}
					></textarea>
					<button class="composer__send" disabled={sending || !text.trim()} aria-label={$t('Send')}>➤</button>
				</div>
			</form>
		{:else if data.isAnnouncements}
			<p class="group__note muted">{$t('Only admins can post in Announcements.')}</p>
		{:else if !isMember}
			<form method="POST" action="?/join" use:enhance class="group__note">
				<button class="group__primary">{$t('Join group')}</button>
			</form>
		{/if}

		{#if isMember && !data.isAnnouncements}
			<form method="POST" action="?/leave" class="group__leave">
				<button>{$t('Leave group')}</button>
			</form>
		{/if}
	{/if}
</main>

<style lang="scss">
	.group {
		display: flex;
		flex-direction: column;
		min-height: calc(100dvh - 80px);
	}
	.group__header {
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		padding: var(--space-sm) 0;
		background: var(--bg-page);
		border-bottom: 1px solid var(--border);
	}
	.group__back {
		font-size: 1.25rem;
		text-decoration: none;
		color: var(--text-body);
		padding: var(--space-xs);
	}
	:global([dir='rtl']) .group__back {
		transform: scaleX(-1);
	}
	.group__titles {
		flex: 1;
		min-width: 0;

		h1 {
			margin: 0;
			font-size: 1.1rem;
		}
	}
	.group__community {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.group__error {
		color: var(--critique);
	}
	.group__gate,
	.group__note {
		text-align: center;
		padding: var(--space-xl) 0;
	}
	.group__primary {
		font: inherit;
		font-weight: 600;
		padding: var(--space-sm) var(--space-lg);
		border: none;
		border-radius: var(--radius-pill);
		background: var(--accent-gradient);
		color: var(--text-inverse);
		cursor: pointer;
	}
	.group__messages {
		flex: 1;
		list-style: none;
		margin: 0;
		padding: var(--space-md) 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
	.group__empty {
		text-align: center;
		padding: var(--space-xl) 0;
	}
	.message {
		display: flex;
		align-items: flex-end;
		gap: var(--space-xs);
		max-width: 80%;

		&--mine {
			align-self: flex-end;
		}
	}
	.message__bubble {
		display: grid;
		gap: 2px;
		padding: var(--space-xs) var(--space-sm);
		border-radius: var(--radius-md);
		border-end-start-radius: var(--radius-sm);
		background: var(--bubble-other);
		color: var(--text-body);
		overflow-wrap: anywhere;
		white-space: pre-wrap;

		.message--mine & {
			background: var(--bubble-me);
			border-end-start-radius: var(--radius-md);
			border-end-end-radius: var(--radius-sm);
		}
	}
	.message__author {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--accent);
	}
	.message__quote {
		font-size: 0.8rem;
		padding: var(--space-xs) var(--space-sm);
		border-inline-start: 3px solid var(--accent);
		border-radius: var(--radius-sm);
		background: var(--bg-muted);
		color: var(--text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.message__footer {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-sm);
		font-size: 0.7rem;
		color: var(--text-muted);
	}
	.message__reply {
		font: inherit;
		background: none;
		border: none;
		padding: 0;
		color: var(--text-muted);
		cursor: pointer;
		opacity: 0;
		transition: opacity 0.15s ease;

		.message:hover &,
		&:focus-visible {
			opacity: 1;
		}

		@media (hover: none) {
			opacity: 1;
		}
	}
	.composer {
		position: sticky;
		bottom: 0;
		display: grid;
		gap: var(--space-xs);
		padding: var(--space-sm) 0;
		background: var(--bg-page);
		border-top: 1px solid var(--border);
	}
	.composer__reply {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		font-size: 0.8rem;
		padding: var(--space-xs) var(--space-sm);
		border-inline-start: 3px solid var(--accent);
		background: var(--bg-muted);
		border-radius: var(--radius-sm);

		span {
			flex: 1;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
		button {
			background: none;
			border: none;
			color: var(--text-muted);
			cursor: pointer;
		}
	}
	.composer__row {
		display: flex;
		gap: var(--space-sm);
		align-items: flex-end;

		textarea {
			flex: 1;
			resize: none;
			font: inherit;
			color: var(--text-body);
			background: var(--bg-card);
			border: 1px solid var(--border);
			border-radius: var(--radius-lg);
			padding: var(--space-sm) var(--space-md);
			max-height: 8rem;
			field-sizing: content;
		}
	}
	.composer__send {
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		border: none;
		border-radius: 50%;
		background: var(--accent-gradient);
		color: var(--text-inverse);
		font-size: 1.1rem;
		cursor: pointer;

		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
	}
	:global([dir='rtl']) .composer__send {
		transform: scaleX(-1);
	}
	.group__leave {
		text-align: center;
		margin-top: var(--space-md);

		button {
			font: inherit;
			font-size: 0.8rem;
			background: none;
			border: none;
			color: var(--critique);
			cursor: pointer;
		}
	}
</style>
