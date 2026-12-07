/**
 * App-icon badge = unread notification count. Native shell: @capawesome badge
 * plugin. Installed PWA: the Badging API where the browser has it. Else: no-op.
 */
import { isNativeApp } from './platform';

type BadgingNavigator = Navigator & {
	setAppBadge?: (count?: number) => Promise<void>;
	clearAppBadge?: () => Promise<void>;
};

export function normalizeBadgeCount(count: number): number {
	if (!Number.isFinite(count)) return 0;

	return Math.max(0, Math.floor(count));
}

export async function setAppBadge(count: number): Promise<void> {
	const safe = normalizeBadgeCount(count);

	try {
		if (isNativeApp()) {
			const { Badge } = await import('@capawesome/capacitor-badge');
			const { isSupported } = await Badge.isSupported();
			if (!isSupported) return;
			if (safe === 0) await Badge.clear();
			else await Badge.set({ count: safe });

			return;
		}

		if (typeof navigator === 'undefined') return;
		const nav = navigator as BadgingNavigator;
		if (!nav.setAppBadge) return;
		if (safe === 0) await nav.clearAppBadge?.();
		else await nav.setAppBadge(safe);
	} catch {
		// Badging is cosmetic; never let it break the page.
	}
}
