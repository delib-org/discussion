/**
 * Native app shell detection (WizCol Chat on iOS / Android, delib-org/wizcol-chat-native).
 *
 * The shell is Capacitor loading this very site. Capacitor injects
 * `window.Capacitor` before the page runs, so detection is synchronous and
 * needs no import — the plugin code is only loaded (dynamically) on devices
 * where it can run, keeping it out of the web first-paint bundle.
 */

export type NativePlatform = 'ios' | 'android';
export type ClientPlatform = NativePlatform | 'web';

interface CapacitorGlobal {
	isNativePlatform?: () => boolean;
	getPlatform?: () => string;
}

function capacitorGlobal(): CapacitorGlobal | undefined {
	if (typeof window === 'undefined') return undefined;

	return (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor;
}

/** True only inside the native app shell. Always false during SSR and in browsers. */
export function isNativeApp(): boolean {
	return capacitorGlobal()?.isNativePlatform?.() === true;
}

/** 'ios' | 'android' inside the shell, 'web' everywhere else. */
export function getClientPlatform(): ClientPlatform {
	if (!isNativeApp()) return 'web';
	const platform = capacitorGlobal()?.getPlatform?.();

	return platform === 'ios' || platform === 'android' ? platform : 'web';
}
