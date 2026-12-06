/** `/c/[id]` — a community: its groups, join/leave, and (admins) join requests. */
import type { Actions, PageServerLoad } from './$types';
import { loadCommunity } from '$lib/server/groups';
import { membershipActions } from '$lib/server/membershipActions';
import { requireUser } from '$lib/server/requireUser';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = requireUser(locals.user, url);

	return loadCommunity(params.id, user.uid);
};

export const actions: Actions = membershipActions;
