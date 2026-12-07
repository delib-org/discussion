<!--
  "⋯" menu on someone else's message: report the message, block / unblock its
  author. Required by Google Play for apps where people post to each other.
  Used by both the threaded view (MessageNode) and the messenger (MessageBubble).
-->
<script lang="ts">
	import { t } from '$lib/i18n';
	import { REPORT_REASONS, REPORT_NOTE_MAX, type ReportReason } from '$lib/moderation';
	import { blockedUsers, reportMessage, setUserBlocked } from '$lib/stores/moderation';
	import Icon from './messenger/Icon.svelte';

	let { statementId, authorId, authorName }: { statementId: string; authorId: string; authorName?: string } =
		$props();

	type Step = 'closed' | 'menu' | 'report' | 'sent';
	let step = $state<Step>('closed');
	let reason = $state<ReportReason>('spam');
	let note = $state('');
	let busy = $state(false);
	let error = $state('');

	const blocked = $derived($blockedUsers.has(authorId));
	const name = $derived(authorName ?? $t('this user'));

	const REASON_LABELS: Record<ReportReason, () => string> = {
		spam: () => $t('Spam'),
		harassment: () => $t('Harassment or hate'),
		inappropriate: () => $t('Inappropriate content'),
		other: () => $t('Something else'),
	};

	function toggle() {
		step = step === 'closed' ? 'menu' : 'closed';
		error = '';
	}

	async function sendReport() {
		busy = true;
		error = '';
		const result = await reportMessage(statementId, reason, note.trim());
		busy = false;
		if (result.ok) step = 'sent';
		else error = $t('Could not send. Please try again.');
	}

	async function toggleBlock() {
		busy = true;
		error = '';
		const result = await setUserBlocked(authorId, !blocked);
		busy = false;
		if (result.ok) step = 'closed';
		else error = $t('Could not save. Please try again.');
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') step = 'closed';
	}
</script>

<div class="msg-menu" onkeydown={onKeydown} role="presentation">
	<button
		type="button"
		class="msg-menu__trigger"
		onclick={toggle}
		aria-haspopup="true"
		aria-expanded={step !== 'closed'}
		aria-label={$t('More actions')}
		title={$t('More actions')}
	>
		<Icon name="more" size={18} />
	</button>

	{#if step !== 'closed'}
		<div class="msg-menu__panel" role="dialog" aria-label={$t('More actions')}>
			{#if step === 'menu'}
				<button type="button" class="msg-menu__item" onclick={() => (step = 'report')}>
					{$t('Report message')}
				</button>
				<button type="button" class="msg-menu__item msg-menu__item--danger" onclick={toggleBlock} disabled={busy}>
					{blocked ? $t('Unblock') : $t('Block')} {name}
				</button>
			{:else if step === 'report'}
				<fieldset class="msg-menu__reasons">
					<legend>{$t('Why are you reporting this message?')}</legend>
					{#each REPORT_REASONS as r (r)}
						<label class="msg-menu__reason">
							<input type="radio" name={`reason-${statementId}`} value={r} bind:group={reason} />
							{REASON_LABELS[r]()}
						</label>
					{/each}
				</fieldset>
				<textarea
					class="msg-menu__note"
					bind:value={note}
					maxlength={REPORT_NOTE_MAX}
					rows="2"
					placeholder={$t('Add details (optional)')}
				></textarea>
				<div class="msg-menu__actions">
					<button type="button" class="msg-menu__item" onclick={() => (step = 'menu')}>{$t('Cancel')}</button>
					<button type="button" class="msg-menu__item msg-menu__item--primary" onclick={sendReport} disabled={busy}>
						{busy ? $t('Sending…') : $t('Send report')}
					</button>
				</div>
			{:else if step === 'sent'}
				<p class="msg-menu__done">{$t('Thanks. We will review this message.')}</p>
				{#if !blocked}
					<button type="button" class="msg-menu__item msg-menu__item--danger" onclick={toggleBlock} disabled={busy}>
						{$t('Block')} {name}
					</button>
				{/if}
				<button type="button" class="msg-menu__item" onclick={() => (step = 'closed')}>{$t('Close')}</button>
			{/if}
			{#if error}
				<p class="msg-menu__error" role="alert">{error}</p>
			{/if}
		</div>
	{/if}
</div>

<style lang="scss">
	.msg-menu {
		position: relative;
		display: inline-flex;

		&__trigger {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			background: none;
			border: none;
			color: var(--text-muted);
			padding: 2px;
			border-radius: var(--radius-pill);
			cursor: pointer;
			&:hover,
			&:focus-visible {
				color: var(--accent);
			}
		}
		&__panel {
			position: absolute;
			inset-inline-end: 0;
			top: 100%;
			z-index: 20;
			min-width: 220px;
			max-width: 280px;
			display: flex;
			flex-direction: column;
			gap: var(--space-xs);
			padding: var(--space-sm);
			background: var(--bg-card);
			border: 1px solid var(--border);
			border-radius: var(--radius-md);
			box-shadow: var(--glass-shadow);
			font-size: 0.9rem;
		}
		&__item {
			text-align: start;
			background: none;
			border: none;
			color: var(--text-body);
			padding: var(--space-xs) var(--space-sm);
			border-radius: var(--radius-sm);
			cursor: pointer;
			&:hover:not(:disabled) {
				background: var(--bg-muted);
			}
			&:disabled {
				opacity: 0.5;
			}
			&--danger {
				color: var(--critique);
			}
			&--primary {
				background: var(--accent);
				color: var(--text-inverse);
				&:hover:not(:disabled) {
					background: var(--accent);
				}
			}
		}
		&__reasons {
			border: none;
			margin: 0;
			padding: 0;
			display: flex;
			flex-direction: column;
			gap: 4px;
			legend {
				font-weight: 600;
				margin-bottom: 4px;
			}
		}
		&__reason {
			display: flex;
			gap: var(--space-xs);
			align-items: center;
		}
		&__note {
			width: 100%;
			box-sizing: border-box;
			font: inherit;
			resize: vertical;
		}
		&__actions {
			display: flex;
			justify-content: flex-end;
			gap: var(--space-xs);
		}
		&__done {
			margin: 0;
		}
		&__error {
			margin: 0;
			color: var(--critique);
		}
	}
</style>
