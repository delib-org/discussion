<!-- Asking the group a question, through the page's `?/ask`. Then its own screen opens, for the first solutions. -->
<script lang="ts">
	import type { ActionResult } from '@sveltejs/kit';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { questionPath } from '$lib/groups/model';
	import { MAX_QUESTION_LENGTH } from '$lib/groups/questions';
	import { t } from '$lib/i18n';

	let {
		open = $bindable(false),
		groupId,
		waiting = false,
		onanswer,
	}: {
		open?: boolean;
		groupId: string;
		/** Slow mode: not yet. */
		waiting?: boolean;
		onanswer?: (result: ActionResult) => void;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let text = $state('');
	let error = $state('');
	let busy = $state(false);

	$effect(() => {
		if (open && !dialog?.open) {
			error = '';
			dialog?.showModal();
		} else if (!open && dialog?.open) dialog.close();
	});
</script>

<dialog bind:this={dialog} class="dialog" aria-labelledby="ask-title" onclose={() => (open = false)}>
	<form
		method="POST"
		action="?/ask"
		use:enhance={({ cancel }) => {
			if (busy) return cancel();
			busy = true;
			error = '';

			return async ({ result }) => {
				busy = false;
				onanswer?.(result);
				if (result.type === 'success') {
					text = '';
					open = false;
					await goto(questionPath(groupId, String(result.data?.questionId)));
				} else if (result.type === 'failure') error = $t(String(result.data?.error ?? 'Failed to send'));
				else error = $t('Failed to send');
			};
		}}
	>
		<h2 id="ask-title">{$t('Ask the group')}</h2>
		<p class="dialog__note">{$t('Everybody suggests solutions and rates them. In the end you choose what is accepted.')}</p>
		<!-- svelte-ignore a11y_autofocus -->
		<textarea name="text" rows="3" maxlength={MAX_QUESTION_LENGTH} required dir="auto" autofocus bind:value={text} aria-label={$t('Your question')} placeholder={$t('For example: how do we improve the garden?')}></textarea>
		{#if error}<p class="dialog__error" role="alert">{error}</p>{/if}
		<div class="dialog__buttons">
			<button type="button" onclick={() => (open = false)}>{$t('Cancel')}</button>
			<button disabled={busy || waiting || !text.trim()}>{$t('Ask')}</button>
		</div>
	</form>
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
	}
</style>
