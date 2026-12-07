<script lang="ts">
	import { lang } from '$lib/i18n';
	import { getLegalDocument, LEGAL_LAST_UPDATED } from '$lib/legal';
	import LegalPage from '$lib/components/LegalPage.svelte';

	// Public page (no sign-in): app stores link to it.
	const legal = $derived(getLegalDocument('deletion', $lang));
</script>

<svelte:head>
	<title>{legal.doc.title} — WizCol Chat</title>
</svelte:head>

<main class="page">
	<LegalPage doc={legal.doc} lang={legal.lang} updatedAt={LEGAL_LAST_UPDATED} />
</main>
