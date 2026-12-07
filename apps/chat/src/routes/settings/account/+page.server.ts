import type { PageServerLoad } from './$types';
import { requireUser } from '$lib/server/requireUser';

export const load: PageServerLoad = ({ locals, url }) => {
	const user = requireUser(locals.user, url);

	return { email: user.email ?? null };
};
