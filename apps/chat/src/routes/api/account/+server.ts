/**
 * DELETE { confirm: true } — delete the signed-in user's WizCol account.
 * See `$lib/server/accountDeletion.ts` for what is deleted and what is kept.
 */
import { json, type RequestHandler } from '@sveltejs/kit';
import { deleteAccount } from '$lib/server/accountDeletion';

const SESSION_COOKIE = '__session';

export const DELETE: RequestHandler = async ({ request, locals, cookies }) => {
	const user = locals.user;
	if (!user) return json({ error: 'Not authenticated' }, { status: 401 });

	let body: { confirm?: unknown };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON body' }, { status: 400 });
	}
	if (body.confirm !== true) return json({ error: 'Confirmation required' }, { status: 400 });

	try {
		const report = await deleteAccount(user.uid);
		cookies.delete(SESSION_COOKIE, { path: '/' });

		return json({ success: true, report });
	} catch (e) {
		console.error('[chat] account deletion failed:', user.uid, e instanceof Error ? e.message : e);

		return json({ error: 'Account deletion failed' }, { status: 500 });
	}
};
