<script lang="ts">
	import { t } from '$lib/i18n';

	let { active }: { active: 'chats' | 'communities' } = $props();
</script>

<nav class="group-tabs" aria-label={$t('Chats and communities')}>
	<a class="group-tabs__tab" class:group-tabs__tab--active={active === 'chats'} href="/chats" aria-current={active === 'chats' ? 'page' : undefined}>
		{$t('Chats')}
	</a>
	<a
		class="group-tabs__tab"
		class:group-tabs__tab--active={active === 'communities'}
		href="/communities"
		aria-current={active === 'communities' ? 'page' : undefined}
	>
		{$t('Communities')}
	</a>
</nav>

<style lang="scss">
	.group-tabs {
		display: flex;
		gap: var(--space-xs);
		margin-bottom: var(--space-lg);
		border-bottom: 1px solid var(--border);
	}
	.group-tabs__tab {
		padding: var(--space-sm) var(--space-md);
		color: var(--text-muted);
		text-decoration: none;
		font-weight: 600;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;

		&--active {
			color: var(--text-primary);
			border-bottom-color: var(--accent);
		}
	}
</style>
