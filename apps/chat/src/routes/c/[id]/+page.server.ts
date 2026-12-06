/** `/c/[id]` — a community: its groups, join/leave, and (admins) join requests. */
import type { Actions, PageServerLoad } from './$types';
import { loadCommunity } from '$lib/server/groups';
import { markSeen } from '$lib/server/groupWrites';
import { membershipActions } from '$lib/server/membershipActions';
import { requireUser } from '$lib/server/requireUser';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = requireUser(locals.user, url);
	const community = await loadCommunity(params.id, user.uid);
	await markSeen(user.uid, community.community);

	return community;
};

export const actions: Actions = membershipActions;
