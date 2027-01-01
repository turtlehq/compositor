import { redirect } from '@sveltejs/kit';

// Graph host UI merged into `/` (workspace pager). Keep the URL for bookmarks
// and `?graph=` links — preserve query string for transport wiring.
export function load({ url }: { url: URL }) {
	const target = url.search ? `/${url.search}` : '/';
	redirect(308, target);
}
