<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import GroupIcon from '$lib/components/groups/GroupIcon.svelte';
	import GroupTabs from '$lib/components/groups/GroupTabs.svelte';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>{$t('Communities')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page communities">
	<GroupTabs active="communities" />

	<a class="communities__new" href="/new/community">＋ {$t('New community')}</a>

	{#if data.communities.length === 0}
		<p class="muted communities__empty">{$t('You are not in any community yet. Open an invite link, or create one.')}</p>
	{:else}
		<ul class="communities__list">
			{#each data.communities as row (row.community.statementId)}
				<li>
					<a class="communities__row" href={`/c/${row.community.statementId}`}>
						<GroupIcon name={row.community.statement} />
						<span class="communities__main">
							<span class="communities__title">{row.community.statement}</span>
							{#if row.community.description}
								<span class="communities__desc">{row.community.description}</span>
							{/if}
						</span>
						{#if row.role === 'admin'}<span class="communities__role">{$t('Admin')}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</main>

<style lang="scss">
	.communities__new {
		display: inline-block;
		margin-bottom: var(--space-md);
		font-weight: 600;
	}
	.communities__list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-xs);
	}
	.communities__row {
		display: flex;
		align-items: center;
		gap: var(--space-md);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--bg-card);
		border: 1px solid var(--border);
		color: var(--text-body);
		text-decoration: none;

		&:hover,
		&:focus-visible {
			border-color: var(--accent);
		}
	}
	.communities__main {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.communities__title {
		font-weight: 600;
		color: var(--text-primary);
	}
	.communities__desc {
		font-size: 0.85rem;
		color: var(--text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.communities__role {
		font-size: 0.75rem;
		color: var(--text-muted);
	}
	.communities__empty {
		padding: var(--space-lg) 0;
	}
</style>
