/** `/new/community` — create a community (+ its Announcements group). */
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireUser } from '$lib/server/requireUser';
import { createCommunity } from '$lib/server/groupWrites';
import { messageOf, readContainerForm } from '$lib/server/groupForms';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireUser(locals.user, url);

	return {};
};

export const actions: Actions = {
	default: async ({ request, locals, url }) => {
		const user = requireUser(locals.user, url);
		let id: string;
		try {
			const community = await createCommunity(user, readContainerForm(await request.formData()));
			id = community.statementId;
		} catch (e) {
			return fail(400, { error: messageOf(e, 'Failed to create community') });
		}

		throw redirect(303, `/c/${id}`);
	},
};
