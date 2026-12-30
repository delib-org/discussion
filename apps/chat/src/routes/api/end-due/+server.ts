/**
 * POST `/api/end-due` — ends the questions whose timer has run out. An open screen
 * calls it at the moment, and a scheduled function every few minutes, for when
 * nobody is there. Open to anybody: it takes nothing and does only what is due.
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { endDue } from '$lib/server/questionTimer';

export const POST: RequestHandler = async () => json({ ended: await endDue() });
