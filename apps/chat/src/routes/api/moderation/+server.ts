/**
 *  POST { action: 'report', statementId, reason, note? } — report a message
 *  POST { action: 'block' | 'unblock', userId }        — (un)block a user
 *  GET                                                  — my blocked user ids
 */
import { json, type RequestHandler } from '@sveltejs/kit';
import { isReportReason } from '$lib/moderation';
import { getBlockedUserIds, reportStatement, setBlocked } from '$lib/server/moderation';

export const POST: RequestHandler = async ({ request, locals }) => {
	const user = locals.user;
	if (!user) return json({ error: 'Not authenticated' }, { status: 401 });

	let body: { action?: string; statementId?: string; reason?: string; note?: string; userId?: string };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON body' }, { status: 400 });
	}

	try {
		switch (body.action) {
			case 'report': {
				if (!body.statementId) return json({ error: 'Missing statementId' }, { status: 400 });
				if (!isReportReason(body.reason)) return json({ error: 'Invalid reason' }, { status: 400 });
				const reportId = await reportStatement(user, body.statementId, body.reason, body.note ?? '');

				return json({ success: true, reportId });
			}
			case 'block':
			case 'unblock': {
				if (!body.userId) return json({ error: 'Missing userId' }, { status: 400 });
				await setBlocked(user, body.userId, body.action === 'block');

				return json({ success: true });
			}
			default:
				return json({ error: 'Unknown action' }, { status: 400 });
		}
	} catch (e) {
		return json({ error: e instanceof Error ? e.message : 'Moderation action failed' }, { status: 500 });
	}
};

export const GET: RequestHandler = async ({ locals }) => {
	const user = locals.user;
	if (!user) return json({ error: 'Not authenticated' }, { status: 401 });

	try {
		return json({ blockedUserIds: await getBlockedUserIds(user.uid) });
	} catch (e) {
		return json({ error: e instanceof Error ? e.message : 'Failed to read' }, { status: 500 });
	}
};
