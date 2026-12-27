import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	// strictPort: a second `pnpm dev` must fail loudly instead of silently grabbing
	// another port. Multiple dev servers share node_modules/.vite, and a second one
	// clobbers the optimizer output the first is serving — which strands the browser
	// on an orphaned runtime chunk whose init_operations() never ran (manifesting as
	// "undefined is not an object (evaluating 'first_child_getter.call')" from bits-ui).
	server: {
		// Match Playwright / agent-smoke health URL (127.0.0.1), not IPv6-only [::1].
		host: '127.0.0.1',
		port: 7777,
		strictPort: true
	},
	preview: {
		host: '127.0.0.1',
		port: 7777,
		strictPort: true
	}
});
