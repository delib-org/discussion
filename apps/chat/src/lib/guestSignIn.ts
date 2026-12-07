/**
 * Sign in with just a name (no Google account): a Firebase anonymous user with
 * a display name. Firebase keeps the anonymous user on the device, so signing
 * in again on the same phone or browser returns to the same account.
 *
 * Useful for testing on several phones, for app-store reviewers, and for
 * people who do not want to use Google.
 */
import type { Auth } from 'firebase/auth';

export const GUEST_NAME_MIN = 2;
export const GUEST_NAME_MAX = 40;
const LAST_NAME_KEY = 'chat.guestName';

export type GuestNameCheck = { ok: true; name: string } | { ok: false; reason: 'too-short' | 'too-long' };

export function checkGuestName(raw: string): GuestNameCheck {
	const name = raw.replace(/\s+/g, ' ').trim();
	if (name.length < GUEST_NAME_MIN) return { ok: false, reason: 'too-short' };
	if (name.length > GUEST_NAME_MAX) return { ok: false, reason: 'too-long' };

	return { ok: true, name };
}

/** The name used last time on this device, to prefill the field. */
export function lastGuestName(): string {
	try {
		return localStorage.getItem(LAST_NAME_KEY) ?? '';
	} catch {
		return '';
	}
}

/**
 * Sign in as a guest and return a fresh ID token that carries the name, ready
 * for `/api/session`. Reuses the device's anonymous user when there is one.
 */
export async function signInAsGuest(auth: Auth, name: string): Promise<string> {
	const { signInAnonymously, updateProfile } = await import('firebase/auth');
	await auth.authStateReady();

	const user =
		auth.currentUser && auth.currentUser.isAnonymous
			? auth.currentUser
			: (await signInAnonymously(auth)).user;

	if (user.displayName !== name) await updateProfile(user, { displayName: name });

	try {
		localStorage.setItem(LAST_NAME_KEY, name);
	} catch {
		// Private mode: the name just won't be prefilled next time.
	}

	// Force a refresh so the token's `name` claim has the new display name.
	return user.getIdToken(true);
}
