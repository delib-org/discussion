/** Form parsing shared by the community/group create pages. */
import { JoinPolicy } from '$lib/groups/model';

export interface ContainerForm {
	name: string;
	description: string;
	policy: JoinPolicy;
}

export function readContainerForm(form: FormData): ContainerForm {
	const policy = String(form.get('policy') ?? JoinPolicy.open);

	return {
		name: String(form.get('name') ?? ''),
		description: String(form.get('description') ?? ''),
		policy: policy === JoinPolicy.approval ? JoinPolicy.approval : JoinPolicy.open,
	};
}

/** Message for `fail()` from a thrown SvelteKit `error()` or a plain Error. */
export function messageOf(e: unknown, fallback: string): string {
	if (e && typeof e === 'object' && 'body' in e) {
		const body = (e as { body?: { message?: string } }).body;
		if (body?.message) return body.message;
	}

	return e instanceof Error ? e.message : fallback;
}

export function statusOf(e: unknown): number {
	return e && typeof e === 'object' && 'status' in e && typeof e.status === 'number' ? e.status : 400;
}
