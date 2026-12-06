<script lang="ts">
	import type { ActionData, PageData } from './$types';
	import { t } from '$lib/i18n';
	import ContainerForm from '$lib/components/groups/ContainerForm.svelte';
	import AppBar from '$lib/components/messenger/AppBar.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<svelte:head>
	<title>{$t('New group')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<AppBar title={$t('New group')} subtitle={data.community.statement} backHref={`/c/${data.community.statementId}`} />

<main class="form-page">
	<ContainerForm kind="group" error={form?.error} submitLabel={$t('Create group')} />
</main>

<style lang="scss">
	.form-page {
		flex: 1;
		padding: var(--space-lg) var(--space-md);
	}
</style>
