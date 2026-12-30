<!-- What was decided on a question: each chosen solution in full, with a check mark. -->
<script lang="ts">
	import type { Decision } from '$lib/groups/questions';

	let { chosen }: { chosen: Decision['chosen'] } = $props();
</script>

<ul class="chosen">
	{#each chosen as { id, text } (id)}
		<li>
			<svg aria-hidden="true" width="24" height="24" viewBox="0 0 22 22">
				<circle cx="11" cy="11" r="11" fill="var(--c-high)" />
				<path d="M6 11.5l3.4 3.3L16 8" fill="none" stroke="var(--bg-card)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
			<span dir="auto">{text}</span>
		</li>
	{/each}
</ul>

<style lang="scss">
	.chosen {
		display: grid;
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;

		li {
			display: flex;
			align-items: flex-start;
			gap: 10px;
		}
		svg {
			flex: none;
		}
		span {
			flex: 1;
			min-width: 0;
			font-size: 1.125rem;
			font-weight: 600;
			line-height: 1.35;
			overflow-wrap: anywhere;
		}
	}
</style>
