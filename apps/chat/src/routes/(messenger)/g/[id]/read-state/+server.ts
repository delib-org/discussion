/**
 * GET `/g/[id]/read-state` — how far every other member has read. The open
 * conversation polls it while its newest own message still shows "Sent", so the
 * ticks turn to "Read" without a reload. Members' read times live on their
 * subscription documents, which the client cannot list.
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadReadByAllUpTo } from '$lib/server/groups';

export const GET: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) return json({ error: 'Not authenticated' }, { status: 401 });

	return json({ readByAllUpTo: await loadReadByAllUpTo(params.id, locals.user.uid) });
};
