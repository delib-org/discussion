/**
 * Native push (FCM through @capacitor-firebase/messaging). The token it mints is
 * the same kind the browser mints, so it goes through the same `/api/push` and
 * lands in the same `pushNotifications/{token}` collection; the existing sender
 * already includes `apns` and `android` blocks.
 */
import { getClientPlatform, isNativeApp, type NativePlatform } from './platform';

export type NativeTokenResult =
	| { ok: true; token: string; platform: NativePlatform }
	| { ok: false; reason: string };

/** Android channel the sender targets (`android.notification.channelId`). */
export const ANDROID_REPLIES_CHANNEL = 'freedi_replies';
const ANDROID_IMPORTANCE_HIGH = 4;
const ANDROID_VISIBILITY_PUBLIC = 1;

async function messaging() {
	const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');

	return FirebaseMessaging;
}

/** Ask permission and mint the native FCM token. Call from a user gesture. */
export async function getNativePushToken(): Promise<NativeTokenResult> {
	if (!isNativeApp()) return { ok: false, reason: 'not-native' };

	try {
		const fm = await messaging();
		const permission = await fm.requestPermissions();
		if (permission.receive !== 'granted') return { ok: false, reason: 'permission-denied' };

		const { token } = await fm.getToken();
		if (!token) return { ok: false, reason: 'no-token' };

		return { ok: true, token, platform: getClientPlatform() as NativePlatform };
	} catch (error) {
		return { ok: false, reason: error instanceof Error ? error.message : 'unknown-error' };
	}
}

/** Whether the user already granted notifications to the native app. */
export async function hasNativePushPermission(): Promise<boolean> {
	if (!isNativeApp()) return false;
	try {
		const fm = await messaging();
		const { receive } = await fm.checkPermissions();

		return receive === 'granted';
	} catch {
		return false;
	}
}

/** Read `data.url` from a notification payload, if it is a usable string. */
export function readNotificationUrl(data: unknown): string | null {
	if (typeof data !== 'object' || data === null) return null;
	const url = (data as Record<string, unknown>).url;

	return typeof url === 'string' && url.length > 0 ? url : null;
}

/**
 * Turn the payload URL into an in-app path. Only same-site URLs are followed
 * (the sender builds absolute URLs on the chat domain); anything else is ignored.
 */
export function toInAppPath(url: string, origin: string): string | null {
	try {
		const parsed = new URL(url, origin);
		if (parsed.origin !== origin) return null;

		return `${parsed.pathname}${parsed.search}${parsed.hash}`;
	} catch {
		return null;
	}
}

export interface NativePushHandlers {
	/** A notification was tapped; navigate to this in-app path. */
	onOpen: (path: string) => void;
	/** FCM rotated the token; register the new one with the server. */
	onToken: (token: string) => void;
}

/**
 * Wire native push listeners once at app start. Returns a cleanup function.
 * No-op outside the native shell.
 */
export async function initNativePush(handlers: NativePushHandlers): Promise<() => void> {
	if (!isNativeApp()) return () => {};

	try {
		const fm = await messaging();
		if (getClientPlatform() === 'android') {
			await fm.createChannel({
				id: ANDROID_REPLIES_CHANNEL,
				name: 'Replies',
				description: 'New replies in discussions you follow',
				importance: ANDROID_IMPORTANCE_HIGH,
				visibility: ANDROID_VISIBILITY_PUBLIC,
			});
		}

		const tap = await fm.addListener('notificationActionPerformed', (event) => {
			const url = readNotificationUrl(event.notification.data);
			const path = url ? toInAppPath(url, window.location.origin) : null;
			if (path) handlers.onOpen(path);
		});
		const refresh = await fm.addListener('tokenReceived', (event) => {
			if (event.token) handlers.onToken(event.token);
		});

		// Returning user who already allowed notifications: refresh the token on
		// the server without asking again (tokens can change between installs).
		// Separate try: a failed refresh (e.g. offline at startup) must not lose
		// the listener handles above, or sign-out could not remove them.
		try {
			const { receive } = await fm.checkPermissions();
			if (receive === 'granted') {
				const { token } = await fm.getToken();
				if (token) handlers.onToken(token);
			}
		} catch (error) {
			console.error('[chat] native push token refresh failed:', error instanceof Error ? error.message : error);
		}

		return () => {
			void tap.remove();
			void refresh.remove();
		};
	} catch (error) {
		console.error('[chat] native push init failed:', error instanceof Error ? error.message : error);

		return () => {};
	}
}
