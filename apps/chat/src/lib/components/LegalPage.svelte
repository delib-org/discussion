<!--
  Renders a legal document (privacy policy, account deletion). The text is
  Hebrew or English; the block sets its own lang/dir so an English policy reads
  left-to-right even when the UI is in an RTL language.
-->
<script lang="ts">
	import type { LegalDocument } from '$lib/legal';

	let { doc, lang, updatedAt }: { doc: LegalDocument; lang: 'he' | 'en'; updatedAt: number } =
		$props();

	const dir = $derived(lang === 'he' ? 'rtl' : 'ltr');
	const dateText = $derived(
		new Date(updatedAt).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', {
			year: 'numeric',
			month: 'long',
			day: 'numeric',
			timeZone: 'UTC',
		}),
	);
</script>

<article class="legal" {lang} {dir}>
	<h1 class="legal__title">{doc.title}</h1>
	<p class="legal__updated">{doc.lastUpdatedLabel}: {dateText}</p>
	<p class="legal__intro">{doc.intro}</p>
	{#each doc.sections as section (section.heading)}
		<section class="legal__section">
			<h2 class="legal__heading">{section.heading}</h2>
			{#each section.paragraphs as paragraph (paragraph)}
				<p>{paragraph}</p>
			{/each}
			{#if section.items?.length}
				<ul class="legal__list">
					{#each section.items as item (item)}
						<li>{item}</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
</article>

<style lang="scss">
	.legal {
		max-width: 680px;
		margin: 0 auto;
		padding: var(--space-lg) var(--space-md) var(--space-xl);
		line-height: 1.6;

		&__title {
			margin: 0 0 var(--space-xs);
			font-size: 1.5rem;
		}
		&__updated {
			margin: 0 0 var(--space-md);
			font-size: 0.85rem;
			color: var(--text-muted);
		}
		&__intro {
			margin: 0 0 var(--space-lg);
		}
		&__section {
			margin-bottom: var(--space-lg);
		}
		&__heading {
			font-size: 1.1rem;
			margin: 0 0 var(--space-xs);
		}
		&__list {
			margin: 0;
			padding-inline-start: var(--space-lg);
		}
	}
</style>
