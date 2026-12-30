<!-- "Delete the question", asked once more in a window, through the question's own `?/remove`. On its screen and on its card. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { questionPath } from '$lib/groups/model';
	import { t } from '$lib/i18n';
	import Icon from './Icon.svelte';

	let {
		groupId,
		questionId,
		hasSolutions,
		ondeleted,
	}: { groupId: string; questionId: string; hasSolutions: boolean; ondeleted?: () => unknown } = $props();

	let dialog: HTMLDialogElement | undefined = $state();
	const titleId = $derived(`delete-${questionId}`);
	let busy = $state(false);
	let error = $state('');

	function ask() {
		error = '';
		dialog?.showModal();
	}
</script>

<button type="button" class="delete" onclick={ask}><Icon name="trash" size={18} />{$t('Delete the question')}</button>

<dialog bind:this={dialog} class="dialog" aria-labelledby={titleId}>
	<form
		method="POST"
		action={`${questionPath(groupId, questionId)}?/remove`}
		use:enhance={({ cancel }) => {
			if (busy) return cancel();
			busy = true;
			error = '';

			return async ({ result }) => {
				busy = false;
				if (result.type === 'success') {
					dialog?.close();
					await ondeleted?.();
				}
				else if (result.type === 'failure') error = $t(String(result.data?.error ?? 'Failed to delete'));
				else error = $t('Failed to delete');
			};
		}}
	>
		<h2 id={titleId}>{$t('Delete this question?')}</h2>
		{#if hasSolutions}<p class="dialog__note">{$t('Your solutions will be deleted with it.')}</p>{/if}
		{#if error}<p class="dialog__error" role="alert">{error}</p>{/if}
		<div class="dialog__buttons">
			<button type="button" onclick={() => dialog?.close()}>{$t('Cancel')}</button>
			<button class="dialog__danger" disabled={busy}>{$t('Delete')}</button>
		</div>
	</form>
</dialog>

<style lang="scss">
	@use '../../../styles/mixins' as *;

	.delete {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 0;
		border: none;
		background: none;
		color: var(--text-muted);
		font: inherit;
		font-size: 0.9rem;
		cursor: pointer;

		&:hover {
			color: var(--critique);
		}
		&:focus-visible {
			outline: 2px solid var(--critique);
			outline-offset: 2px;
		}
	}
	.dialog {
		@include small-dialog;
	}
	.dialog__note {
		margin: 0 0 var(--space-md);
		color: var(--text-muted);
	}
	.dialog .dialog__buttons .dialog__danger {
		color: var(--critique);
	}
</style>
