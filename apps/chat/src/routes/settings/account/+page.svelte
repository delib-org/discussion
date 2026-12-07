<!--
  Account & privacy: links to the privacy policy, and account deletion (required
  by Google Play / the App Store). Deletion is irreversible, so it sits behind an
  explicit "I understand" checkbox.
-->
<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { t } from '$lib/i18n';
	import { signOutEverywhere } from '$lib/firebaseClient';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let understood = $state(false);
	let deleting = $state(false);
	let error = $state('');

	async function deleteMyAccount() {
		if (!understood || deleting) return;
		deleting = true;
		error = '';
		try {
			const res = await fetch('/api/account', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ confirm: true }),
			});
			if (!res.ok) throw new Error('delete failed');
			await signOutEverywhere();
			await invalidateAll();
			await goto('/?accountDeleted=1');
		} catch {
			error = $t('We could not delete your account. Please try again.');
			deleting = false;
		}
	}
</script>

<svelte:head>
	<title>{$t('Account & privacy')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="account">
	<a class="account__back" href="/settings/notifications">← {$t('Back')}</a>
	<h1 class="account__title">{$t('Account & privacy')}</h1>
	{#if data.email}
		<p class="account__muted">{$t('Signed in as')} {data.email}</p>
	{/if}

	<section class="account__card">
		<a href="/privacy">{$t('Privacy policy')}</a>
		<a href="/terms">{$t('Terms of use')}</a>
	</section>

	<section class="account__card account__card--danger">
		<h2 class="account__heading">{$t('Delete my account')}</h2>
		<p>
			{$t(
				'Your WizCol account is shared by all WizCol apps. Deleting it removes you from all of them and cannot be undone.',
			)}
		</p>
		<p>
			{$t(
				'Your profile, notifications and follows are deleted. Messages you wrote stay in the discussions as "Deleted user", without your name or photo.',
			)}
		</p>
		<a class="account__link" href="/delete-account">{$t('More about deleting your account')}</a>

		<label class="account__confirm">
			<input type="checkbox" bind:checked={understood} disabled={deleting} />
			{$t('I understand that this cannot be undone')}
		</label>
		<button
			class="account__delete"
			type="button"
			onclick={deleteMyAccount}
			disabled={!understood || deleting}
		>
			{deleting ? $t('Deleting…') : $t('Delete my account')}
		</button>
		{#if error}
			<p class="account__error" role="alert">{error}</p>
		{/if}
	</section>
</main>

<style lang="scss">
	@use '../../../styles/mixins' as *;

	.account {
		max-width: 560px;
		margin: 0 auto;
		padding: var(--space-lg) var(--space-md);
		display: flex;
		flex-direction: column;
		gap: var(--space-md);

		&__back {
			font-size: 0.85rem;
			color: var(--text-muted);
		}
		&__title {
			margin: 0;
			font-size: 1.3rem;
			@include text-gradient;
		}
		&__muted {
			margin: 0;
			color: var(--text-muted);
			font-size: 0.9rem;
		}
		&__card {
			@include glass;
			border: 1px solid var(--glass-border);
			border-radius: var(--radius-md);
			padding: var(--space-md);
			display: flex;
			flex-direction: column;
			gap: var(--space-sm);

			p {
				margin: 0;
			}

			&--danger {
				border-color: var(--critique);
			}
		}
		&__heading {
			margin: 0;
			font-size: 1.05rem;
			color: var(--critique);
		}
		&__link {
			font-size: 0.9rem;
		}
		&__confirm {
			display: flex;
			align-items: center;
			gap: var(--space-xs);
			font-size: 0.9rem;
		}
		&__delete {
			align-self: flex-start;
			background: var(--critique);
			color: var(--text-inverse);
			border: none;
			border-radius: var(--radius-pill);
			padding: var(--space-sm) var(--space-lg);
			font-weight: 600;
			cursor: pointer;
			&:disabled {
				opacity: 0.5;
				cursor: default;
			}
		}
		&__error {
			color: var(--critique);
		}
	}
</style>
