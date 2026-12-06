<script lang="ts">
	import { page } from '$app/state';
	import { t } from '$lib/i18n';

	const COPIED_MS = 2000;
	let copied = $state(false);

	async function copy() {
		const link = `${page.url.origin}${page.url.pathname}`;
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

<button type="button" class="invite-link" onclick={copy}>
	🔗 {copied ? $t('Link copied') : $t('Invite link')}
</button>

<style lang="scss">
	.invite-link {
		font: inherit;
		font-size: 0.85rem;
		padding: var(--space-xs) var(--space-md);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-pill);
		background: transparent;
		color: var(--text-body);
		cursor: pointer;
	}
</style>
