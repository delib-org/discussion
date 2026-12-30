/** Asks the server to end a question at the moment its timer runs out, while a screen that shows it is open. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
/** Not everybody's screen at once. */
const SPREAD_MS = 2000;

export function endWhenDue(at: number): () => void {
	const wait = Math.max(0, at - Date.now()) + 300 + Math.random() * SPREAD_MS;
	// Nobody keeps a screen open for weeks, and a longer timer would fire at once.
	if (wait > MAX_TIMEOUT_MS) return () => {};
	const timer = setTimeout(() => {
		fetch('/api/end-due', { method: 'POST' }).catch((e) =>
			console.info('[chat] the timer is left to the server:', e instanceof Error ? e.message : e),
		);
	}, wait);

	return () => clearTimeout(timer);
}
