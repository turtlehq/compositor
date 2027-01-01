import type { ElectrobunConfig } from 'electrobun';

export default {
	app: {
		name: 'turtleOS Stage',
		identifier: 'computer.turtleos.stage',
		version: '0.0.1'
	},
	build: {
		mainProcess: 'bun',
		bun: {
			entrypoint: 'src/bun/index.ts'
		},
		// `pnpm build:desktop` emits the adapter-static SPA to desktop/dist.
		// Bundle it into the webview's views:// tree. Electrobun's own output
		// goes to desktop/build/.
		copy: {
			'dist/index.html': 'views/mainview/index.html',
			'dist/_app': 'views/mainview/_app'
		},
		watchIgnore: ['dist/**'],
		mac: { bundleCEF: false },
		linux: { bundleCEF: false },
		win: { bundleCEF: false }
	}
} satisfies ElectrobunConfig;
