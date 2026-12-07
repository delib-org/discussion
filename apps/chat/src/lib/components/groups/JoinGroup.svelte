<script lang="ts">
	/**
	 * The Join button of a group. A group can only be joined from inside its
	 * community, so when the person is not in the community yet, the button asks
	 * first and then joins both in one step (`?/joinWithCommunity`).
	 */
	import { enhance } from '$app/forms';
	import { t } from '$lib/i18n';

	interface Props {
		/** The group's own join policy. */
		policy: string;
		communityName: string;
		communityPolicy: string;
		/** My role in the community, or null when I am not in it. */
		communityRole: string | null;
	}

	let { policy, communityName, communityPolicy, communityRole }: Props = $props();

	const ACTIVE = new Set(['admin', 'member', 'statement-creator']);
	const inCommunity = $derived(communityRole != null && ACTIVE.has(communityRole));
	const askCommunity = $derived(communityPolicy === 'approval');

	let asking = $state(false);
	let busy = $state(false);

	const submitting = () => {
		busy = true;

		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
			asking = false;
		};
	};
</script>

{#if inCommunity}
	<form method="POST" action="?/join" use:enhance={submitting}>
		<button class="join-group__primary" disabled={busy}>
			{policy === 'approval' ? $t('Ask to join') : $t('Join group')}
		</button>
	</form>
{:else if communityRole === 'waiting'}
	<p class="join-group__note">{$t('Your request to join the community is waiting for an admin.')}</p>
{:else if !asking}
	<button class="join-group__primary" onclick={() => (asking = true)}>
		{policy === 'approval' ? $t('Ask to join') : $t('Join group')}
	</button>
{:else}
	<div class="join-group__ask" role="dialog" aria-labelledby="join-group-question">
		<p id="join-group-question">
			{$t('This group is part of a community. To join it, first join the community')}
			<strong dir="auto">{communityName}</strong>
		</p>
		<form method="POST" action="?/joinWithCommunity" use:enhance={submitting} class="join-group__actions">
			<button class="join-group__primary" disabled={busy}>
				{askCommunity ? $t('Ask to join the community') : $t('Join community and group')}
			</button>
			<button type="button" class="join-group__secondary" onclick={() => (asking = false)} disabled={busy}>
				{$t('Not now')}
			</button>
		</form>
	</div>
{/if}

<style lang="scss">
	.join-group__primary {
		font: inherit;
		font-weight: 600;
		padding: var(--space-sm) var(--space-lg);
		border: none;
		border-radius: var(--radius-pill);
		background: var(--chat-unread);
		color: var(--text-inverse);
		cursor: pointer;

		&:disabled {
			opacity: 0.6;
			cursor: default;
		}
	}
	.join-group__secondary {
		font: inherit;
		padding: var(--space-sm) var(--space-lg);
		border: none;
		border-radius: var(--radius-pill);
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
	}
	.join-group__note {
		margin: 0;
		color: var(--text-muted);
	}
	.join-group__ask {
		display: grid;
		gap: var(--space-sm);
		justify-items: center;
		max-width: 26rem;
		margin: 0 auto;
		text-align: center;
		color: var(--text-primary);

		p {
			margin: 0;
		}
		strong {
			display: block;
		}
	}
	.join-group__actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-xs);
	}
</style>
