<script lang="ts">
	import type { ActionData } from './$types';
	import { t } from '$lib/i18n';
	import ContainerForm from '$lib/components/groups/ContainerForm.svelte';
	import AppBar from '$lib/components/messenger/AppBar.svelte';

	let { form }: { form: ActionData } = $props();
</script>

<svelte:head>
	<title>{$t('New community')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<AppBar title={$t('New community')} backHref="/communities" />

<main class="form-page">
	<p class="muted">{$t('A community holds several groups. An Announcements group is created with it.')}</p>
	<ContainerForm kind="community" error={form?.error} submitLabel={$t('Create community')} />
</main>

<style lang="scss">
	.form-page {
		flex: 1;
		padding: var(--space-lg) var(--space-md);
	}
</style>
