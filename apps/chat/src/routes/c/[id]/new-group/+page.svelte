<script lang="ts">
	import type { ActionData, PageData } from './$types';
	import { t } from '$lib/i18n';
	import ContainerForm from '$lib/components/groups/ContainerForm.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<svelte:head>
	<title>{$t('New group')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page">
	<nav class="breadcrumb"><a href={`/c/${data.community.statementId}`}>← {data.community.statement}</a></nav>
	<h1>{$t('New group')}</h1>
	<ContainerForm kind="group" error={form?.error} submitLabel={$t('Create group')} />
</main>
