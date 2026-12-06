<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import GroupIcon from '$lib/components/groups/GroupIcon.svelte';
	import UnreadBadge from '$lib/components/groups/UnreadBadge.svelte';
	import GroupTabs from '$lib/components/groups/GroupTabs.svelte';
	import { timeAgo } from '$lib/chat/time';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>{$t('Chats')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page chats">
	<GroupTabs active="chats" />

	{#if data.chats.length === 0}
		<section class="chats__empty">
			<p>{$t('You are not in any group yet.')}</p>
			<a class="chats__cta" href="/communities">{$t('Find or create a community')}</a>
		</section>
	{:else}
		<ul class="chats__list">
			{#each data.chats as row (row.group.statementId)}
				{@const last = row.group.lastSubStatements?.[0]}
				<li>
					<a class="chats__row" href={`/g/${row.group.statementId}`}>
						<GroupIcon name={row.group.statement} announcements={row.isAnnouncements} />
						<span class="chats__main">
							<span class="chats__title">
								{row.isAnnouncements ? $t('Announcements') : row.group.statement}
							</span>
							{#if row.communityName}<span class="chats__community">{row.communityName}</span>{/if}
							{#if last}
								<span class="chats__preview">{last.creator?.displayName}: {last.statement}</span>
							{/if}
						</span>
						<span class="chats__meta">
							<span class="chats__time">{timeAgo(row.lastActivity)}</span>
							<UnreadBadge count={row.unread} />
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</main>

<style lang="scss">
	.chats__list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-xs);
	}
	.chats__row {
		display: flex;
		align-items: center;
		gap: var(--space-md);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--bg-card);
		border: 1px solid var(--border);
		color: var(--text-body);
		text-decoration: none;
		transition: border-color 0.15s ease;

		&:hover,
		&:focus-visible {
			border-color: var(--accent);
		}
	}
	.chats__main {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.chats__title {
		font-weight: 600;
		color: var(--text-primary);
	}
	.chats__community,
	.chats__time {
		font-size: 0.75rem;
		color: var(--text-muted);
	}
	.chats__preview {
		font-size: 0.85rem;
		color: var(--text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chats__meta {
		display: grid;
		justify-items: end;
		gap: var(--space-xs);
	}
	.chats__empty {
		text-align: center;
		padding: var(--space-xl) 0;
		color: var(--text-muted);
	}
	.chats__cta {
		display: inline-block;
		margin-top: var(--space-md);
	}
</style>
