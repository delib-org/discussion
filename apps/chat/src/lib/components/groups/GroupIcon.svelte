<script lang="ts">
	import Icon from '$lib/components/messenger/Icon.svelte';

	let {
		name,
		announcements = false,
		community = false,
		size = 44,
	}: { name: string; announcements?: boolean; community?: boolean; size?: number } = $props();

	const HUES = 8;
	const initial = $derived(name.trim().charAt(0).toUpperCase() || '#');
	// Stable colour per name, from the same palette as sender names.
	const hue = $derived.by(() => {
		let h = 0;
		for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;

		return h % HUES;
	});
</script>

<span
	class="group-icon"
	class:group-icon--announcements={announcements}
	class:group-icon--community={community}
	style:--size={`${size}px`}
	style:--tone={`var(--sender-${hue})`}
	aria-hidden="true"
>
	{#if announcements}
		<Icon name="megaphone" size={Math.round(size * 0.52)} flipInRtl />
	{:else if community}
		<Icon name="community" size={Math.round(size * 0.55)} />
	{:else}
		{initial}
	{/if}
</span>

<style lang="scss">
	.group-icon {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		background: color-mix(in srgb, var(--tone) 22%, var(--chat-bar));
		color: var(--tone);
		font-weight: 600;
		font-size: calc(var(--size) * 0.42);

		// Communities are rounded squares, groups are circles.
		&--community {
			border-radius: 28%;
		}
		&--announcements {
			background: color-mix(in srgb, var(--chat-unread) 18%, var(--chat-bar));
			color: var(--chat-unread);
		}
	}
</style>
