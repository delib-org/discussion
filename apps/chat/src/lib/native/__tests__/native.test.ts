import { afterEach, describe, expect, it, vi } from 'vitest';
import { getClientPlatform, isNativeApp } from '../platform';
import { readNotificationUrl, toInAppPath } from '../push';
import { normalizeBadgeCount, setAppBadge } from '../badge';

type CapacitorStub = { isNativePlatform: () => boolean; getPlatform: () => string };

function stubWindow(capacitor?: CapacitorStub): void {
	vi.stubGlobal('window', { Capacitor: capacitor, location: { origin: 'https://chat.example' } });
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('platform detection', () => {
	it('is web when there is no window (SSR)', () => {
		expect(isNativeApp()).toBe(false);
		expect(getClientPlatform()).toBe('web');
	});

	it('is web in a browser without Capacitor', () => {
		stubWindow();
		expect(isNativeApp()).toBe(false);
		expect(getClientPlatform()).toBe('web');
	});

	it('reports ios / android inside the shell', () => {
		stubWindow({ isNativePlatform: () => true, getPlatform: () => 'ios' });
		expect(isNativeApp()).toBe(true);
		expect(getClientPlatform()).toBe('ios');

		stubWindow({ isNativePlatform: () => true, getPlatform: () => 'android' });
		expect(getClientPlatform()).toBe('android');
	});

	it('treats Capacitor running on the web as web', () => {
		stubWindow({ isNativePlatform: () => false, getPlatform: () => 'web' });
		expect(isNativeApp()).toBe(false);
		expect(getClientPlatform()).toBe('web');
	});
});

describe('readNotificationUrl', () => {
	it('reads a string url from the data payload', () => {
		expect(readNotificationUrl({ url: 'https://chat.example/q/1' })).toBe('https://chat.example/q/1');
	});

	it('ignores missing, empty or non-string urls', () => {
		expect(readNotificationUrl(undefined)).toBeNull();
		expect(readNotificationUrl(null)).toBeNull();
		expect(readNotificationUrl({})).toBeNull();
		expect(readNotificationUrl({ url: '' })).toBeNull();
		expect(readNotificationUrl({ url: 42 })).toBeNull();
	});
});

describe('toInAppPath', () => {
	const origin = 'https://chat.example';

	it('keeps path, query and hash of same-site urls', () => {
		expect(toInAppPath('https://chat.example/q/1?x=2#r', origin)).toBe('/q/1?x=2#r');
	});

	it('resolves relative urls against the origin', () => {
		expect(toInAppPath('/q/abc', origin)).toBe('/q/abc');
	});

	it('refuses other sites', () => {
		expect(toInAppPath('https://evil.example/q/1', origin)).toBeNull();
	});
});

describe('badge', () => {
	it('normalizes counts', () => {
		expect(normalizeBadgeCount(3.7)).toBe(3);
		expect(normalizeBadgeCount(-2)).toBe(0);
		expect(normalizeBadgeCount(Number.NaN)).toBe(0);
	});

	it('uses the Badging API in browsers that have it', async () => {
		const setAppBadgeSpy = vi.fn(async () => {});
		const clearAppBadge = vi.fn(async () => {});
		stubWindow();
		vi.stubGlobal('navigator', { setAppBadge: setAppBadgeSpy, clearAppBadge });

		await setAppBadge(5);
		await setAppBadge(0);

		expect(setAppBadgeSpy).toHaveBeenCalledWith(5);
		expect(clearAppBadge).toHaveBeenCalledTimes(1);
	});

	it('does nothing where badging is unsupported', async () => {
		stubWindow();
		vi.stubGlobal('navigator', {});
		await expect(setAppBadge(3)).resolves.toBeUndefined();
	});
});
