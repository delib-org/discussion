<script lang="ts">
	import { get } from 'svelte/store';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/firebaseClient';
	import { signInWithGoogle } from '$lib/native';
	import { safeRedirectPath } from '$lib/safeRedirect';
	import { checkGuestName, GUEST_NAME_MAX, lastGuestName, signInAsGuest } from '$lib/guestSignIn';
	import { onMount } from 'svelte';
	import { t } from '$lib/i18n';

	// Lazy Google sign-in (§6.4). Never gates reading; draft-preserving — returns
	// to the page the user was on (and the parent they were replying to).
	let busy = $state(false);
	let errorMsg = $state('');

	const redirectTo = $derived(safeRedirectPath(page.url.searchParams.get('redirectTo'), '/'));

	let guestName = $state('');

	onMount(() => {
		guestName = lastGuestName();
	});

	async function startSession(getIdToken: () => Promise<string>) {
		busy = true;
		errorMsg = '';
		try {
			const idToken = await getIdToken();
			const res = await fetch('/api/session', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ idToken }),
			});
			if (!res.ok) throw new Error(get(t)('Session creation failed'));

			await goto(redirectTo, { invalidateAll: true });
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : get(t)('Sign-in failed');
		} finally {
			busy = false;
		}
	}

	function signIn() {
		// Popup in browsers, the native Google sheet inside the app shell.
		void startSession(async () => (await signInWithGoogle(await auth())).user.getIdToken());
	}

	function signInGuest(e: SubmitEvent) {
		e.preventDefault();
		const check = checkGuestName(guestName);
		if (!check.ok) {
			errorMsg = get(t)('Please enter a name of 2 to 40 characters');

			return;
		}
		void startSession(async () => signInAsGuest(await auth(), check.name));
	}
</script>

<svelte:head>
	<title>{$t('Sign in — Dialectical Chat')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page signin">
	<h1>{$t('Sign in')}</h1>
	<p class="muted">{$t('Reading is always open. Sign in to post answers, evidence, and votes.')}</p>
	<button class="signin__btn" onclick={signIn} disabled={busy}>
		{busy ? $t('Signing in…') : $t('Continue with Google')}
	</button>
	<p class="signin__or">{$t('or')}</p>
	<form class="signin__guest" onsubmit={signInGuest}>
		<label class="signin__guest-label" for="guest-name">{$t('Continue with a name only')}</label>
		<input
			id="guest-name"
			class="signin__guest-input"
			bind:value={guestName}
			maxlength={GUEST_NAME_MAX}
			autocomplete="nickname"
			placeholder={$t('Your name')}
			disabled={busy}
		/>
		<button class="signin__guest-btn" type="submit" disabled={busy}>{$t('Continue')}</button>
		<p class="muted signin__guest-hint">{$t('No Google account needed. You stay signed in on this device.')}</p>
	</form>
	{#if errorMsg}
		<p class="signin__error">{errorMsg}</p>
	{/if}
	<a class="muted signin__skip" href={redirectTo}>{$t('Back without signing in')}</a>
	<p class="muted signin__legal">
		{$t('By continuing you agree to the')}
		<a href="/terms">{$t('Terms of use')}</a>
		·
		<a href="/privacy">{$t('Privacy policy')}</a>
	</p>
</main>

<style lang="scss">
	.signin {
		max-width: 420px;
		text-align: center;
		&__btn {
			margin-top: var(--space-lg);
			background: var(--accent);
			color: var(--text-inverse);
			border: none;
			border-radius: var(--radius-pill);
			padding: var(--space-sm) var(--space-xl);
			font-weight: 600;
			font-size: 1rem;
			cursor: pointer;
			&:disabled {
				opacity: 0.6;
				cursor: default;
			}
		}
		&__or {
			margin: var(--space-md) 0 0;
			color: var(--text-muted);
			font-size: 0.85rem;
		}
		&__guest {
			margin-top: var(--space-sm);
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: var(--space-xs);
		}
		&__guest-label {
			flex-basis: 100%;
			font-weight: 600;
		}
		&__guest-input {
			flex: 1 1 180px;
			max-width: 240px;
			font: inherit;
			padding: var(--space-xs) var(--space-sm);
			border-radius: var(--radius-pill);
			border: 1px solid var(--border-strong);
			background: var(--bg-card);
			color: var(--text-body);
		}
		&__guest-btn {
			border: 1px solid var(--accent);
			background: none;
			color: var(--accent);
			border-radius: var(--radius-pill);
			padding: var(--space-xs) var(--space-lg);
			font-weight: 600;
			cursor: pointer;
			&:disabled {
				opacity: 0.6;
				cursor: default;
			}
		}
		&__guest-hint {
			flex-basis: 100%;
			margin: 0;
			font-size: 0.8rem;
		}
		&__error {
			color: var(--critique);
			margin-top: var(--space-md);
		}
		&__legal {
			margin-top: var(--space-md);
			font-size: 0.8rem;
		}
		&__skip {
			display: block;
			margin-top: var(--space-lg);
			font-size: 0.85rem;
		}
	}
</style>
