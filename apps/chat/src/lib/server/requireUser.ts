import { redirect } from '@sveltejs/kit';
import type { SessionUser } from './writeActions';

/** Signed-in user or a redirect to sign-in that comes back to this page. */
export function requireUser(user: SessionUser | null, url: URL): SessionUser {
	if (!user) throw redirect(303, `/signin?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);

	return user;
}
