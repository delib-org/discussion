<!-- Under a message: how many replies its branch has. Opens the branch. -->
<script lang="ts">
	import type { Statement } from '@freedi/shared-types';
	import { lang, t, tp } from '$lib/i18n';
	import { listTime } from '$lib/groups/dates';
	import { isGroupQuestion } from '$lib/groups/model';
	import { repliesBefore } from '$lib/groups/questions';
	import Icon from './Icon.svelte';

	let { message, mine, href }: { message: Statement; mine: boolean; href: string } = $props();

	/** On a question Freedi's functions count its solutions there, not the replies. */
	const asked = $derived(isGroupQuestion(message));
	const count = $derived(asked ? repliesBefore(message) : (message.descendantMessageCount ?? 0));
</script>

{#if count > 0}
	<a class="branch" class:branch--mine={mine} {href}>
		<Icon name="branch" size={16} flipInRtl />
		<strong>{count === 1 ? $t('1 reply') : $tp('{{count}} replies', { count })}</strong>
		{#if message.lastChildUpdate && !asked}<span>{listTime(message.lastChildUpdate, $lang, $t)}</span>{/if}
	</a>
{/if}

<style lang="scss">
	.branch {
		display: flex;
		align-items: center;
		gap: 6px;
		width: fit-content;
		min-height: 32px;
		// In line with the bubble above it: past the avatar on the others' side.
		margin-block: 3px 6px;
		margin-inline: calc(var(--space-md) + 36px) auto;
		padding: 4px 12px;
		border-radius: var(--radius-pill);
		background: var(--chat-chip);
		box-shadow: var(--bubble-shadow);
		color: var(--text-muted);
		font-size: 0.8rem;

		strong {
			color: var(--chat-unread);
			font-weight: 600;
		}
		&:hover {
			text-decoration: none;
			background: var(--chat-row-hover);
		}
		&:focus-visible {
			outline: 2px solid var(--chat-unread);
		}
	}
	.branch--mine {
		margin-inline: auto var(--space-md);
	}
</style>
