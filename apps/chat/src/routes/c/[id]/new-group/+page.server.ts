/** `/c/[id]/new-group` — a community admin creates a group in it. */
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireUser } from '$lib/server/requireUser';
import { getStatement } from '$lib/server/conversation';
import { rolesOf } from '$lib/server/groups';
import { createGroup } from '$lib/server/groupWrites';
import { messageOf, readContainerForm } from '$lib/server/groupForms';
import { canCreateGroup, isCommunity } from '$lib/groups/model';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = requireUser(locals.user, url);
	const community = await getStatement(params.id);
	if (!community || !isCommunity(community)) throw error(404, 'Community not found');
	const role = (await rolesOf(user.uid, [params.id])).get(params.id);
	if (!canCreateGroup(role)) throw error(403, 'Only community admins can create groups');

	return { community };
};

export const actions: Actions = {
	default: async ({ request, locals, params, url }) => {
		const user = requireUser(locals.user, url);
		let id: string;
		try {
			const group = await createGroup(user, params.id, readContainerForm(await request.formData()));
			id = group.statementId;
		} catch (e) {
			return fail(400, { error: messageOf(e, 'Failed to create group') });
		}

		throw redirect(303, `/g/${id}`);
	},
};
