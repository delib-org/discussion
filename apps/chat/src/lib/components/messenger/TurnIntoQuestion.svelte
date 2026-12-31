<!-- Turns a message into a question to the group, through the page's `?/ask`. Then its own screen opens, for the first solutions. -->
<script lang="ts">
	import type { Statement } from '@freedi/shared-types';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { splitPictures } from '$lib/chat/pictures';
	import { fullText } from '$lib/groups/messageText';
	import { questionPath } from '$lib/groups/model';
	import { MAX_QUESTION_LENGTH, cleanText } from '$lib/groups/questions';
	import { t, tp } from '$lib/i18n';

	let { message = $bindable(null), groupId, uid }: { message?: Statement | null; groupId: string; uid: string } = $props();

	let dialog = $state<HTMLDialogElement>();
	let text = $state('');
	let error = $state('');
	let busy = $state(false);

	// Nobody changes the words of somebody else, not even an admin.
	const mine = $derived(message?.creatorId === uid);
	const parts = $derived(splitPictures(message ? fullText(message) : ''));
	const tooLong = $derived(cleanText(text).length > MAX_QUESTION_LENGTH);

	$effect(() => {
		if (message && dialog && !dialog.open) {
			error = '';
			text = cleanText(parts.words);
			dialog.showModal();
		} else if (!message && dialog?.open) dialog.close();
	});
</script>

<dialog bind:this={dialog} class="dialog" aria-labelledby="ask-title" onclose={() => (message = null)}>
	{#if message}
		<form
			method="POST"
			action="?/ask"
			use:enhance={({ cancel }) => {
				if (busy) return cancel();
				busy = true;
				error = '';

				return async ({ result }) => {
					busy = false;
					if (result.type === 'success') {
						message = null;
						await goto(questionPath(groupId, String(result.data?.questionId)));
					} else if (result.type === 'failure') error = $t(String(result.data?.error ?? 'Failed to save'));
					else error = $t('Failed to save');
				};
			}}
		>
			<input type="hidden" name="messageId" value={message.statementId} />
			<h2 id="ask-title">{$t('Turn into a question')}</h2>
			<p class="dialog__note">{$t('Everybody suggests solutions and rates them. In the end you choose what is accepted.')}</p>
			<textarea name="text" rows="3" required readonly={!mine} dir="auto" bind:value={text} aria-label={$t('Your question')}></textarea>
			{#if parts.pictures.length > 0}<p class="dialog__note">{$t('Pictures are left out of the question.')}</p>{/if}
			{#if tooLong}<p class="dialog__error" role="alert">{$tp('A question can have up to {{count}} characters. Shorten it first.', { count: MAX_QUESTION_LENGTH })}</p>{/if}
			{#if error}<p class="dialog__error" role="alert">{error}</p>{/if}
			<div class="dialog__buttons">
				<button type="button" onclick={() => (message = null)}>{$t('Cancel')}</button>
				<button disabled={busy || tooLong || !text.trim()}>{$t('Turn into a question')}</button>
			</div>
		</form>
	{/if}
</dialog>

<style lang="scss">
	@use '../../../styles/mixins' as *;

	.dialog {
		@include small-dialog;

		width: min(26rem, calc(100vw - 32px));
	}
	.dialog__note {
		margin: 0 0 var(--space-md);
		font-size: 0.9rem;
		color: var(--text-muted);
	}
	textarea {
		box-sizing: border-box;
		width: 100%;
		margin-bottom: var(--space-md);
		padding: 12px 14px;
		border: 2px solid var(--question);
		border-radius: 14px;
		background: var(--bg-card);
		color: var(--text-body);
		font: inherit;
		font-size: 1.1rem;
		font-weight: 600;
		line-height: 1.4;
		resize: none;

		&:read-only {
			border-color: var(--question-border);
			outline: none;
		}
	}
</style>
