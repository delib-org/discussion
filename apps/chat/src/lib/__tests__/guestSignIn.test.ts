import { afterEach, describe, expect, it, vi } from 'vitest';

const fb = vi.hoisted(() => ({
	signInAnonymously: vi.fn(),
	updateProfile: vi.fn(async (user: { displayName: string | null }, p: { displayName: string }) => {
		user.displayName = p.displayName;
	}),
}));
vi.mock('firebase/auth', () => fb);

import { checkGuestName, signInAsGuest } from '../guestSignIn';

function makeUser(isAnonymous: boolean, displayName: string | null = null) {
	return { isAnonymous, displayName, getIdToken: vi.fn(async (force?: boolean) => (force ? 'fresh-token' : 'old')) };
}

afterEach(() => {
	vi.clearAllMocks();
	vi.unstubAllGlobals();
});

describe('checkGuestName', () => {
	it('trims and collapses spaces', () => {
		expect(checkGuestName('  Tal   Yaron ')).toEqual({ ok: true, name: 'Tal Yaron' });
	});
	it('rejects too short and too long names', () => {
		expect(checkGuestName(' a ')).toEqual({ ok: false, reason: 'too-short' });
		expect(checkGuestName('x'.repeat(41))).toEqual({ ok: false, reason: 'too-long' });
	});
});

describe('signInAsGuest', () => {
	it('creates an anonymous user, names it and returns a fresh token', async () => {
		vi.stubGlobal('localStorage', { setItem: vi.fn(), getItem: vi.fn() });
		const user = makeUser(true);
		fb.signInAnonymously.mockResolvedValue({ user });
		const auth = { currentUser: null, authStateReady: async () => {} };

		const token = await signInAsGuest(auth as never, 'Phone 1');

		expect(fb.signInAnonymously).toHaveBeenCalledTimes(1);
		expect(user.displayName).toBe('Phone 1');
		expect(token).toBe('fresh-token');
	});

	it('reuses the device’s anonymous user', async () => {
		vi.stubGlobal('localStorage', { setItem: vi.fn(), getItem: vi.fn() });
		const user = makeUser(true, 'Phone 1');
		const auth = { currentUser: user, authStateReady: async () => {} };

		await signInAsGuest(auth as never, 'Phone 1');

		expect(fb.signInAnonymously).not.toHaveBeenCalled();
		expect(fb.updateProfile).not.toHaveBeenCalled();
	});
});
