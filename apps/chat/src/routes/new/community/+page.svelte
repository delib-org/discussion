<script lang="ts">
	import type { ActionData } from './$types';
	import { t } from '$lib/i18n';
	import ContainerForm from '$lib/components/groups/ContainerForm.svelte';

	let { form }: { form: ActionData } = $props();
</script>

<svelte:head>
	<title>{$t('New community')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page">
	<nav class="breadcrumb"><a href="/communities">← {$t('Communities')}</a></nav>
	<h1>{$t('New community')}</h1>
	<p class="muted">{$t('A community holds several groups. An Announcements group is created with it.')}</p>
	<ContainerForm kind="community" error={form?.error} submitLabel={$t('Create community')} />
</main>
