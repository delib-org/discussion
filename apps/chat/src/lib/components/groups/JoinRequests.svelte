<script lang="ts">
	import { enhance } from '$app/forms';
	import type { StatementSubscription } from '@freedi/shared-types';
	import { t } from '$lib/i18n';
	import Avatar from '$lib/components/Avatar.svelte';

	let { waiting }: { waiting: StatementSubscription[] } = $props();
</script>

{#if waiting.length > 0}
	<section class="join-requests" aria-labelledby="join-requests-title">
		<h2 id="join-requests-title">{$t('Asked to join')}</h2>
		<ul>
			{#each waiting as request (request.userId)}
				<li class="join-requests__row">
					<Avatar name={request.user.displayName} photoURL={request.user.photoURL ?? null} />
					<span class="join-requests__name">{request.user.displayName}</span>
					<form method="POST" use:enhance>
						<input type="hidden" name="memberId" value={request.userId} />
						<button formaction="?/approve" class="join-requests__approve">{$t('Approve')}</button>
						<button formaction="?/reject" class="join-requests__reject">{$t('Decline')}</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style lang="scss">
	.join-requests {
		margin: var(--space-md) 0;
		padding: var(--space-md);
		border: 1px solid var(--amber);
		border-radius: var(--radius-md);
		background: var(--amber-soft);

		h2 {
			font-size: 1rem;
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
			gap: var(--space-xs);
		}
	}
	.join-requests__name {
		flex: 1;
	}
	.join-requests__approve,
	.join-requests__reject {
		font: inherit;
		font-size: 0.85rem;
		padding: var(--space-xs) var(--space-md);
		border-radius: var(--radius-pill);
		cursor: pointer;
	}
	.join-requests__approve {
		border: none;
		background: var(--strengthen);
		color: var(--text-inverse);
	}
	.join-requests__reject {
		border: 1px solid var(--border-strong);
		background: transparent;
		color: var(--text-body);
	}
</style>
