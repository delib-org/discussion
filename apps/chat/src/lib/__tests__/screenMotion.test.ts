import { describe, expect, it, vi } from 'vitest';
import { ignoreInterruption, motionBetween } from '../screenMotion';

describe('motionBetween', () => {
	it.each([
		['/chats', '/g/a', 'forward'],
		['/g/a', '/g/a/info', 'forward'],
		['/g/a/info', '/g/a', 'back'],
		['/g/a', '/chats', 'back'],
		['/g/a', '/g/a/b/m', 'forward'],
		['/g/a/b/m', '/g/a', 'back'],
		['/communities', '/c/a', 'forward'],
		['/c/a', '/g/b', 'forward'],
		['/c/a', '/c/a/new-group', 'forward'],
		['/settings', '/settings/notifications', 'forward'],
		['/settings', '/chats', 'back'],
		['/chats', '/communities', 'fade'],
		['/', '/chats', 'fade'],
	])('%s → %s: %s', (from, to, motion) => {
		expect(motionBetween(from, to)).toBe(motion);
	});

	it('follows the back button between screens of the same depth', () => {
		expect(motionBetween('/g/a', '/g/b')).toBe('forward');
		expect(motionBetween('/g/b', '/g/a', -1)).toBe('back');
	});
});

describe('ignoreInterruption', () => {
	it('leaves no unhandled error when a move is cut short by the next one', async () => {
		const onUnhandled = vi.fn();
		process.on('unhandledRejection', onUnhandled);
		const aborted = () => Promise.reject(new Error('navigation aborted'));
		ignoreInterruption({ ready: aborted(), updateCallbackDone: aborted(), finished: aborted() });
		// Node reports an unhandled rejection only after the pending promises ran.
		await new Promise((resolve) => setTimeout(resolve, 0));
		process.off('unhandledRejection', onUnhandled);

		expect(onUnhandled).not.toHaveBeenCalled();
	});
});
