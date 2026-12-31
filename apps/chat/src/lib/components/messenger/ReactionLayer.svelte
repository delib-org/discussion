<!-- What opens over a conversation for its reactions and votes: the bar, who reacted, and an error. -->
<script lang="ts">
	import { tick } from 'svelte';
	import { fullText } from '$lib/groups/messageText';
	import type { Statement } from '@freedi/shared-types';
	import type { MessageReactions } from '$lib/groups/messageReactions.svelte';
	import type { MessageVotes } from '$lib/groups/messageVotes.svelte';
	import { canVoteOn } from '$lib/groups/votes';
	import { t } from '$lib/i18n';
	import ReactionList from './ReactionList.svelte';
	import ReactionPicker from './ReactionPicker.svelte';

	let {
		reactions,
		votes,
		messages,
		uid,
		names,
		canReact,
		onReply,
		mayReply,
		branchHrefOf,
		onEdit,
		onDelete,
		onHide,
		mayHide,
		onReport,
		mayReport,
		onAsk,
		mayAsk,
	}: {
		reactions: MessageReactions;
		votes: MessageVotes;
		messages: Statement[];
		uid: string;
		names: Map<string, string>;
		canReact: boolean;
		/** Quotes a message in the box. */
		onReply?: (message: Statement) => void;
		mayReply?: (message: Statement) => boolean;
		/** Where to reply to a message in a branch, when I may. */
		branchHrefOf?: (message: Statement) => string | undefined;
		/** Puts one of my messages in the box to change it. */
		onEdit?: (message: Statement) => void;
		/** Asks to delete one of my messages. */
		onDelete?: (message: Statement) => void;
		/** Asks to hide a message of somebody else. */
		onHide?: (message: Statement) => void;
		mayHide?: (message: Statement) => boolean;
		/** Asks to report a message of somebody else. */
		onReport?: (message: Statement) => void;
		mayReport?: (message: Statement) => boolean;
		/** Asks to turn a message into a question to the group. */
		onAsk?: (message: Statement) => void;
		mayAsk?: (message: Statement) => boolean;
	} = $props();

	const shown = $derived(messages.find((m) => m.statementId === reactions.shownId));
	/** For what goes on in the text box: it cannot get the focus while the menu is open. */
	async function inBox(act: (message: Statement) => void, message: Statement) {
		reactions.target = null;
		await tick();
		act(message);
	}

	const onShown = $derived(shown ? reactions.of(shown) : {});
</script>

<!-- `message` is read from the target, so each choice uses it before the bar closes. -->
{#if reactions.target}
	{@const { message, anchor } = reactions.target}
	<ReactionPicker
		{anchor}
		{canReact}
		mine={reactions.of(message)[uid]}
		vote={votes.mine(message)}
		onvote={canReact && canVoteOn(message, uid)
			? (vote) => {
					votes.vote(message, vote);
					reactions.target = null;
				}
			: undefined}
		text={fullText(message)}
		onreply={onReply && (mayReply?.(message) ?? true) ? () => inBox(onReply, message) : undefined}
		branchHref={branchHrefOf?.(message)}
		onedit={onEdit && message.creatorId === uid
			? () => inBox(onEdit, message)
			: undefined}
		ondelete={onDelete && message.creatorId === uid
			? () => {
					onDelete(message);
					reactions.target = null;
				}
			: undefined}
		onhide={onHide && mayHide?.(message)
			? () => {
					onHide(message);
					reactions.target = null;
				}
			: undefined}
		onreport={onReport && mayReport?.(message)
			? () => {
					onReport(message);
					reactions.target = null;
				}
			: undefined}
		onask={onAsk && mayAsk?.(message)
			? () => {
					onAsk(message);
					reactions.target = null;
				}
			: undefined}
		onpick={(emoji) => reactions.react(message, emoji)}
		onclose={() => (reactions.target = null)}
	/>
{/if}

{#if shown && Object.keys(onShown).length > 0}
	<ReactionList
		reactions={onShown}
		{uid}
		nameOf={(id) => names.get(id) || $t('Anonymous')}
		{canReact}
		onremove={() => {
			reactions.react(shown, onShown[uid]);
			reactions.shownId = null;
		}}
		onclose={() => (reactions.shownId = null)}
	/>
{/if}

{#if reactions.error || votes.error}
	<p class="reaction-error" role="alert">{reactions.error || votes.error}</p>
{/if}

<style lang="scss">
	.reaction-error {
		margin: 0;
		padding: var(--space-sm) var(--space-md);
		text-align: center;
		background: var(--chat-bar);
		color: var(--critique);
	}
</style>
