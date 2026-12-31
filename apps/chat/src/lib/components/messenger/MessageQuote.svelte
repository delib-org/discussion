<!-- What a message says, for an admin who decides about it: its words, and its pictures as pictures. -->
<script lang="ts">
	import { splitPictures } from '$lib/chat/pictures';
	import Attachments from './Attachments.svelte';

	let { text }: { text: string } = $props();

	const words = $derived(splitPictures(text).words);
</script>

<blockquote>
	<Attachments {text} />
	{#if words}<p>{words}</p>{/if}
</blockquote>

<style lang="scss">
	blockquote {
		max-height: 40vh;
		margin: 0;
		padding: var(--space-sm);
		overflow-y: auto;
		border-radius: 8px;
		background: color-mix(in srgb, var(--text-body) 6%, transparent);
	}
	p {
		margin: 0;
		white-space: pre-wrap;
		unicode-bidi: plaintext;
		overflow-wrap: anywhere;
	}
</style>
