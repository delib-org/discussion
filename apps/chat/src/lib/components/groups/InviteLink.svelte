<script lang="ts">
	import { page } from '$app/state';
	import { t } from '$lib/i18n';
	import RowButton from '$lib/components/messenger/RowButton.svelte';

	/** Path people open to join (e.g. `/c/<id>` or `/g/<id>`). */
	let { path }: { path: string } = $props();

	const COPIED_MS = 2000;
	let copied = $state(false);

	async function share() {
		const link = `${page.url.origin}${path}`;
		try {
			if (navigator.share) {
				await navigator.share({ url: link });

				return;
			}
			await navigator.clipboard.writeText(link);
			copied = true;
			setTimeout(() => (copied = false), COPIED_MS);
		} catch (e) {
			// Share sheet dismissed, or clipboard blocked.
			console.info('[chat] invite link not shared:', e instanceof Error ? e.message : e);
		}
	}
</script>

<RowButton icon="link" label={copied ? $t('Link copied') : $t('Invite via link')} onclick={share} />
