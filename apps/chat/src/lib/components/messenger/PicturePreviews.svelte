<!-- Over the message box: the pictures that will be sent, each with a button that takes it out. -->
<script lang="ts">
	import { t, tp } from '$lib/i18n';
	import type { PictureDraft } from '$lib/chat/pictureDraft.svelte';
	import { MAX_PICTURES } from '$lib/chat/pictures';
	import Icon from './Icon.svelte';

	let {
		pictures,
		draft,
		onRemove,
	}: {
		/** Addresses of those already stored. */
		pictures: string[];
		draft: PictureDraft;
		onRemove: (address: string) => void;
	} = $props();
</script>

{#snippet picture(src: string, alt: string, remove: () => void)}
	<img {src} {alt} referrerpolicy="no-referrer" />
	<button type="button" onclick={remove} aria-label={$t('Remove picture')} title={$t('Remove picture')}>
		<Icon name="close" size={16} />
	</button>
{/snippet}

{#if pictures.length > 0 || draft.uploads.length > 0}
	<ul class="pictures">
		{#each pictures as address (address)}
			<li>{@render picture(address, $t('Picture'), () => onRemove(address))}</li>
		{/each}
		{#each draft.uploads as { id, preview } (id)}
			<li class="pictures__loading" aria-busy="true">
				{@render picture(preview, $t('Adding the picture…'), () => draft.remove(id))}
			</li>
		{/each}
	</ul>
{/if}
{#if draft.problem}
	<p class="problem" role="alert">
		{#if draft.problem === 'too-many'}{$tp('At most {{count}} pictures in one message', { count: MAX_PICTURES })}
		{:else if draft.problem === 'too-large'}{$t('This picture is too large')}
		{:else if draft.problem === 'not-a-picture'}{$t('Only pictures can be added this way')}
		{:else}{$t('The picture could not be added. Try again.')}{/if}
	</p>
{/if}

<style lang="scss">
	.pictures {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 10px 12px 0;
		list-style: none;

		li {
			position: relative;
		}
		img {
			display: block;
			width: 72px;
			height: 72px;
			border-radius: 10px;
			object-fit: cover;
			background: color-mix(in srgb, var(--text-body) 6%, transparent);
		}
		button {
			position: absolute;
			inset-block-start: 2px;
			inset-inline-end: 2px;
			display: grid;
			place-items: center;
			width: 24px;
			height: 24px;
			padding: 0;
			border: none;
			border-radius: 50%;
			background: var(--chat-bar);
			color: var(--text-body);
			box-shadow: var(--bubble-shadow);
			cursor: pointer;

			&:focus-visible {
				outline: 2px solid var(--chat-unread);
			}
		}
	}
	.pictures__loading img {
		opacity: 0.45;
	}
	.problem {
		margin: 0;
		padding: 8px 14px 0;
		font-size: 0.8rem;
		color: var(--critique);
	}
</style>
