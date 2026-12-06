/** `/communities` — the communities I'm in. */
import type { PageServerLoad } from './$types';
import { loadMyCommunities } from '$lib/server/groups';
import { requireUser } from '$lib/server/requireUser';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requireUser(locals.user, url);

	return { communities: await loadMyCommunities(user.uid) };
};
