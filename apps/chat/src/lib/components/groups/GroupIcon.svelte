<script lang="ts">
	let { name, announcements = false, size = 44 }: { name: string; announcements?: boolean; size?: number } = $props();

	const initial = $derived(name.trim().charAt(0).toUpperCase() || '#');
</script>

<span class="group-icon" class:group-icon--announcements={announcements} style:--size={`${size}px`} aria-hidden="true">
	{announcements ? '📢' : initial}
</span>

<style lang="scss">
	.group-icon {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		background: var(--accent-gradient);
		color: var(--text-inverse);
		font-weight: 600;
		font-size: calc(var(--size) * 0.42);

		&--announcements {
			background: var(--amber-soft);
		}
	}
</style>
