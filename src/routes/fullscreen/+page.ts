import { redirect } from '@sveltejs/kit';

// The workspace now lives at the index route; keep the old URL working.
export function load() {
	redirect(308, '/');
}
