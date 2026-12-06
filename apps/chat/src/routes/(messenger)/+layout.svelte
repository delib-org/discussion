<script lang="ts">
	let { children } = $props();
</script>

<div class="messenger">
	{@render children()}
</div>

<style lang="scss">
	.messenger {
		max-width: 760px;
		margin: 0 auto;
		// The shell owns the scroll: bars stick to it, and a conversation scrolls inside it.
		height: 100dvh;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		background: var(--chat-bar);
		border-inline: 1px solid var(--chat-divider);
	}
</style>
