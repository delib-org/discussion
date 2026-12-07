/**
 * Google sign-in that works in the browser AND in the native shell.
 *
 * Google refuses its OAuth page inside WebViews, so `signInWithPopup` fails in
 * the app. There we run the native Google sheet and hand its credential to the
 * web Firebase SDK, so `onAuthStateChanged` and `/api/session` work unchanged.
 */
import type { Auth, UserCredential } from 'firebase/auth';
import { isNativeApp } from './platform';

export async function signInWithGoogle(auth: Auth): Promise<UserCredential> {
	const { GoogleAuthProvider, signInWithPopup, signInWithCredential } = await import(
		'firebase/auth'
	);

	if (!isNativeApp()) return signInWithPopup(auth, new GoogleAuthProvider());

	const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
	const result = await FirebaseAuthentication.signInWithGoogle();
	const idToken = result.credential?.idToken;
	if (!idToken) throw new Error('Google sign-in returned no ID token');

	return signInWithCredential(
		auth,
		GoogleAuthProvider.credential(idToken, result.credential?.accessToken),
	);
}

/** Also end the native Google session, so the next sign-in shows the account picker. */
export async function signOutNative(): Promise<void> {
	if (!isNativeApp()) return;
	try {
		const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
		await FirebaseAuthentication.signOut();
	} catch {
		// Best-effort: the web session is already gone.
	}
}
