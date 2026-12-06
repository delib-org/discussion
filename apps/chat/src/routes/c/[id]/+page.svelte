<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import { t } from '$lib/i18n';
	import GroupIcon from '$lib/components/groups/GroupIcon.svelte';
	import InviteLink from '$lib/components/groups/InviteLink.svelte';
	import JoinRequests from '$lib/components/groups/JoinRequests.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const isMember = $derived(data.role === 'admin' || data.role === 'member' || data.role === 'statement-creator');
	const isWaiting = $derived(data.role === 'waiting');
</script>

<svelte:head>
	<title>{data.community.statement}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page community">
	<nav class="breadcrumb"><a href="/communities">← {$t('Communities')}</a></nav>

	<header class="community__header">
		<GroupIcon name={data.community.statement} size={64} />
		<div>
			<h1>{data.community.statement}</h1>
			{#if data.community.description}<p class="muted">{data.community.description}</p>{/if}
		</div>
	</header>

	{#if form && 'error' in form && form.error}<p class="community__error" role="alert">{form.error}</p>{/if}

	{#if !isMember}
		<section class="community__join">
			{#if isWaiting}
				<p>{$t('Your request to join is waiting for an admin.')}</p>
			{:else}
				<form method="POST" action="?/join" use:enhance>
					<button class="community__primary">
						{data.policy === 'approval' ? $t('Ask to join') : $t('Join community')}
					</button>
				</form>
			{/if}
		</section>
	{:else}
		<div class="community__actions">
			<InviteLink />
			{#if data.canCreateGroup}
				<a class="community__primary" href={`/c/${data.community.statementId}/new-group`}>＋ {$t('New group')}</a>
			{/if}
		</div>

		<JoinRequests waiting={data.waiting} />

		<h2 class="community__section">{$t('Groups')}</h2>
		<ul class="community__groups">
			{#each data.groups as row (row.group.statementId)}
				{@const joined = row.role === 'admin' || row.role === 'member' || row.role === 'statement-creator'}
				<li class="community__group">
					<a href={`/g/${row.group.statementId}`} class="community__group-link">
						<GroupIcon name={row.group.statement} announcements={row.isAnnouncements} size={40} />
						<span class="community__group-main">
							<span class="community__group-name">
								{row.isAnnouncements ? $t('Announcements') : row.group.statement}
							</span>
							{#if row.group.description}<span class="muted">{row.group.description}</span>{/if}
						</span>
					</a>
					{#if joined}
						<span class="community__badge">{$t('Joined')}</span>
					{:else if row.role === 'waiting'}
						<span class="community__badge">{$t('Requested')}</span>
					{:else}
						<form method="POST" action={`/g/${row.group.statementId}?/join`} use:enhance>
							<button class="community__join-btn">
								{row.policy === 'approval' ? $t('Ask to join') : $t('Join')}
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>

		<form method="POST" action="?/leave" class="community__leave">
			<button>{$t('Leave community')}</button>
		</form>
	{/if}
</main>

<style lang="scss">
	.community__header {
		display: flex;
		align-items: center;
		gap: var(--space-md);
		margin-bottom: var(--space-lg);

		h1 {
			margin: 0;
		}
	}
	.community__error {
		color: var(--critique);
	}
	.community__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		align-items: center;
	}
	.community__primary {
		display: inline-block;
		font: inherit;
		font-weight: 600;
		padding: var(--space-sm) var(--space-lg);
		border: none;
		border-radius: var(--radius-pill);
		background: var(--accent-gradient);
		color: var(--text-inverse);
		text-decoration: none;
		cursor: pointer;
	}
	.community__section {
		font-size: 1rem;
		margin: var(--space-lg) 0 var(--space-sm);
		color: var(--text-muted);
	}
	.community__groups {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-xs);
	}
	.community__group {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--bg-card);
		border: 1px solid var(--border);
	}
	.community__group-link {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--space-md);
		color: var(--text-body);
		text-decoration: none;
	}
	.community__group-main {
		display: grid;
		gap: 2px;
		min-width: 0;

		.muted {
			font-size: 0.85rem;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
	}
	.community__group-name {
		font-weight: 600;
		color: var(--text-primary);
	}
	.community__badge {
		font-size: 0.75rem;
		color: var(--text-muted);
	}
	.community__join-btn {
		font: inherit;
		font-size: 0.85rem;
		padding: var(--space-xs) var(--space-md);
		border: 1px solid var(--accent);
		border-radius: var(--radius-pill);
		background: transparent;
		color: var(--accent);
		cursor: pointer;
	}
	.community__leave {
		margin-top: var(--space-xl);

		button {
			font: inherit;
			font-size: 0.85rem;
			background: none;
			border: none;
			color: var(--critique);
			cursor: pointer;
		}
	}
</style>
