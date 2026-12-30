/** `/g/[id]/q/[question]` — one question to the group: suggest, change my solution, end it, open it again, and delete it. */
import { fail, type RequestEvent } from '@sveltejs/kit';
import type { Actions } from './$types';
import { messageOf, statusOf } from '$lib/server/groupForms';
import { decide, deleteQuestion, editSolution, reopen, suggestSolution } from '$lib/server/groupQuestions';
import { setTimer } from '$lib/server/questionTimer';
import { requireUser } from '$lib/server/requireUser';
import type { SessionUser } from '$lib/server/writeActions';

type Event = RequestEvent<{ id: string; question: string }>;

const isId = (value: unknown): value is string => typeof value === 'string' && value !== '' && !value.includes('/');

/** Runs `write` with the form of the signed-in person, and says why when it was refused. */
async function submit<T extends object>(
	{ locals, url, request }: Event,
	fallback: string,
	write: (user: SessionUser, form: FormData) => Promise<T>,
) {
	const user = requireUser(locals.user, url);
	const form = await request.formData();
	try {
		return await write(user, form);
	} catch (e) {
		return fail(statusOf(e), { error: messageOf(e, fallback) });
	}
}

export const actions: Actions = {
	suggest: (event) =>
		submit(event, 'Failed to save', async (user, form) => ({
			suggested: await suggestSolution(user, event.params.id, event.params.question, String(form.get('text') ?? '')),
		})),
	edit: (event) =>
		submit(event, 'Failed to save', async (user, form) => {
			const solutionId = form.get('solutionId');
			if (!isId(solutionId)) throw new Error('Missing solution');
			await editSolution(user, event.params.id, event.params.question, solutionId, String(form.get('text') ?? ''));

			return { edited: true };
		}),
	decide: (event) =>
		submit(event, 'Failed to save', async (user, form) => {
			await decide(user, event.params.id, event.params.question, form.getAll('solutionId').filter(isId));

			return { decided: true };
		}),
	reopen: (event) =>
		submit(event, 'Failed to save', async (user) => {
			await reopen(user, event.params.id, event.params.question);

			return { reopened: true };
		}),
	/** Without a time it turns the timer off. */
	timer: (event) =>
		submit(event, 'Failed to save', async (user, form) => {
			const at = form.get('at');
			await setTimer(user, event.params.id, event.params.question, at ? { at: Number(at), top: Number(form.get('top')) } : null);

			return { timer: true };
		}),
	remove: (event) =>
		submit(event, 'Failed to delete', async (user) => {
			await deleteQuestion(user, event.params.id, event.params.question);

			return { removed: true };
		}),
};
