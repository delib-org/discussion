/** POST `/g/[id]/q/[question]/rate` `{ solutionId, rating }` — my rating of one solution, -1 to 1 in steps of a half. */
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isRating } from '$lib/groups/questions';
import { rateSolution } from '$lib/server/groupQuestions';

export const POST: RequestHandler = async ({ locals, params, request }) => {
	if (!locals.user) throw error(401, 'Not authenticated');
	const body: { solutionId?: unknown; rating?: unknown } | null = await request.json().catch(() => null);
	const solutionId = body?.solutionId;
	const rating = body?.rating;
	if (typeof solutionId !== 'string' || !solutionId || solutionId.includes('/')) throw error(400, 'Missing solution');
	if (!isRating(rating)) throw error(400, 'Unknown rating');
	await rateSolution(locals.user, params.id, params.question, solutionId, rating);

	return json({ ok: true });
};
