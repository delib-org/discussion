/** `/g/[id]/info` — group info: description, members, invite, leave. */
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loadGroup } from '$lib/server/groups';
import { membershipActions } from '$lib/server/membershipActions';
import { requireUser } from '$lib/server/requireUser';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = requireUser(locals.user, url);
	const group = await loadGroup(params.id, user.uid);
	// Non-members see the join screen on the conversation page instead.
	if (!group.canRead) throw redirect(303, `/g/${params.id}`);

	return { ...group, messages: [], uid: user.uid };
};

export const actions: Actions = membershipActions;
