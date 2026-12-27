import adapterAuto from '@sveltejs/adapter-auto';
import adapterStatic from '@sveltejs/adapter-static';

// `SVELTE_ADAPTER=static` (used by `pnpm build:desktop`) emits a SPA under
// desktop/build for the Electrobun wrapper (docs/adr/0002). The default keeps
// adapter-auto for the published library demo.
const desktopBuild = process.env.SVELTE_ADAPTER === 'static';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	compilerOptions: {
		// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
		runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
	},
	kit: {
		alias: {
			$ui: 'src/routes/ui'
		},
		adapter: desktopBuild
			? adapterStatic({
					pages: 'desktop/dist',
					assets: 'desktop/dist',
					fallback: 'index.html',
					strict: false
				})
			: adapterAuto()
	}
};

export default config;
