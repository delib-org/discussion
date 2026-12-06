<script lang="ts">
	import type { Statement } from '@freedi/shared-types';
	import { t } from '$lib/i18n';
	import { senderColour } from '$lib/groups/conversation';
	import Icon from './Icon.svelte';

	let {
		text = $bindable(''),
		replyTo = $bindable(null),
		disabled = false,
		inputEl = $bindable(),
	}: {
		text?: string;
		replyTo?: Statement | null;
		disabled?: boolean;
		inputEl?: HTMLTextAreaElement;
	} = $props();

	function onKeydown(e: KeyboardEvent) {
		// Enter sends on a keyboard; on touch devices Enter adds a line, as in WhatsApp.
		const touch = window.matchMedia('(hover: none)').matches;
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !touch) {
			e.preventDefault();
			(e.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
		}
	}
</script>

<div class="composer">
	<div class="composer__field">
		{#if replyTo}
			<div class="composer__reply" style:--quoted={`var(--sender-${senderColour(replyTo.creatorId)})`}>
				<span class="composer__reply-body">
					<span class="composer__reply-name">{replyTo.creator?.displayName}</span>
					<span class="composer__reply-text">{replyTo.statement}</span>
				</span>
				<button type="button" onclick={() => (replyTo = null)} aria-label={$t('Cancel reply')}>
					<Icon name="close" size={18} />
				</button>
			</div>
			<input type="hidden" name="replyTo" value={replyTo.statementId} />
		{/if}
		<textarea
			bind:this={inputEl}
			bind:value={text}
			name="text"
			rows="1"
			maxlength="4000"
			required
			dir="auto"
			placeholder={$t('Message')}
			aria-label={$t('Message')}
			onkeydown={onKeydown}
		></textarea>
	</div>
	<button class="composer__send" disabled={disabled || !text.trim()} aria-label={$t('Send')}>
		<Icon name="send" size={22} flipInRtl filled />
	</button>
</div>

<style lang="scss">
	.composer {
		display: flex;
		align-items: flex-end;
		gap: var(--space-sm);
		padding: 6px var(--space-sm) calc(6px + env(safe-area-inset-bottom));
	}
	.composer__field {
		flex: 1;
		min-width: 0;
		border-radius: 24px;
		background: var(--chat-bar);
		box-shadow: var(--bubble-shadow);
		overflow: hidden;

		textarea {
			display: block;
			width: 100%;
			border: none;
			outline: none;
			resize: none;
			background: none;
			font: inherit;
			font-size: 1rem;
			line-height: 1.35;
			color: var(--text-body);
			padding: 12px 16px;
			max-height: 8.5rem;
			field-sizing: content;
		}
	}
	.composer__reply {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		margin: 6px 6px 0;
		padding: 6px 10px;
		border-inline-start: 4px solid var(--quoted);
		border-radius: 8px;
		background: color-mix(in srgb, var(--text-body) 6%, transparent);

		button {
			display: grid;
			place-items: center;
			border: none;
			background: none;
			color: var(--text-muted);
			cursor: pointer;
		}
	}
	.composer__reply-body {
		flex: 1;
		min-width: 0;
		display: grid;
	}
	.composer__reply-name {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--quoted);
	}
	.composer__reply-text {
		font-size: 0.85rem;
		color: var(--text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.composer__send {
		flex: none;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border: none;
		border-radius: 50%;
		background: var(--chat-unread);
		color: var(--text-inverse);
		cursor: pointer;
		transition: transform 0.15s ease, opacity 0.15s ease;

		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
		&:not(:disabled):active {
			transform: scale(0.94);
		}
	}
</style>
