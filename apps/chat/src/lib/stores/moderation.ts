/**
 * Client side of report & block. `blockedUsers` hides blocked people's messages
 * on every screen; it is loaded once per signed-in session (ModerationSync).
 */
import { writable } from 'svelte/store';
import type { ReportReason } from '$lib/moderation';

export const blockedUsers = writable<Set<string>>(new Set());

type Result = { ok: true } | { ok: false; reason: string };

async function post(body: Record<string, unknown>): Promise<Result> {
	try {
		const res = await fetch('/api/moderation', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
		});
		if (!res.ok) {
			const data = (await res.json().catch(() => ({}))) as { error?: string };

			return { ok: false, reason: data.error ?? `http-${res.status}` };
		}

		return { ok: true };
	} catch (error) {
		return { ok: false, reason: error instanceof Error ? error.message : 'network-error' };
	}
}

export async function loadBlockedUsers(): Promise<void> {
	try {
		const res = await fetch('/api/moderation');
		if (!res.ok) return;
		const data = (await res.json()) as { blockedUserIds?: string[] };
		blockedUsers.set(new Set(data.blockedUserIds ?? []));
	} catch {
		// Keep the current list; a failed read must not break the page.
	}
}

export function reportMessage(statementId: string, reason: ReportReason, note = ''): Promise<Result> {
	return post({ action: 'report', statementId, reason, note });
}

export async function setUserBlocked(userId: string, blocked: boolean): Promise<Result> {
	const result = await post({ action: blocked ? 'block' : 'unblock', userId });
	if (result.ok) {
		blockedUsers.update((current) => {
			const next = new Set(current);
			if (blocked) next.add(userId);
			else next.delete(userId);

			return next;
		});
	}

	return result;
}
