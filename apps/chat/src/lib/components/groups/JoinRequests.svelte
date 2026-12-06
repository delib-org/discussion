<script lang="ts">
	import { enhance } from '$app/forms';
	import type { StatementSubscription } from '@freedi/shared-types';
	import { t } from '$lib/i18n';
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon from '$lib/components/messenger/Icon.svelte';

	let { waiting }: { waiting: StatementSubscription[] } = $props();
</script>

{#if waiting.length > 0}
	<section class="join-requests" aria-labelledby="join-requests-title">
		<h2 id="join-requests-title">{$t('Asked to join')}</h2>
		<ul>
			{#each waiting as request (request.userId)}
				<li class="join-requests__row">
					<Avatar name={request.user.displayName} photoURL={request.user.photoURL ?? null} size={40} />
					<span class="join-requests__name">{request.user.displayName}</span>
					<form method="POST" use:enhance>
						<input type="hidden" name="memberId" value={request.userId} />
						<button formaction="?/reject" class="join-requests__btn" aria-label={$t('Decline')} title={$t('Decline')}>
							<Icon name="close" size={20} />
						</button>
						<button
							formaction="?/approve"
							class="join-requests__btn join-requests__btn--approve"
							aria-label={$t('Approve')}
							title={$t('Approve')}
						>
							<Icon name="check" size={20} />
						</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style lang="scss">
	.join-requests {
		margin: var(--space-sm) 0;
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--chat-chip);
		box-shadow: var(--bubble-shadow);

		h2 {
			font-size: 0.85rem;
			font-weight: 600;
			color: var(--chat-unread);
			margin: 0 0 var(--space-sm);
		}
		ul {
			list-style: none;
			margin: 0;
			padding: 0;
			display: grid;
			gap: var(--space-sm);
		}
	}
	.join-requests__row {
		display: flex;
		align-items: center;
		gap: var(--space-sm);

		form {
			display: flex;
			gap: var(--space-sm);
		}
	}
	.join-requests__name {
		flex: 1;
		min-width: 0;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.join-requests__btn {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border: 1px solid var(--border-strong);
		border-radius: 50%;
		background: none;
		color: var(--text-muted);
		cursor: pointer;

		&--approve {
			border-color: transparent;
			background: var(--chat-unread);
			color: var(--text-inverse);
		}
	}
</style>
