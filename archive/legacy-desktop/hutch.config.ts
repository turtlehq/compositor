// @hutch cli=0.27.1 cottontail=0.7.0-canary.10
export default {
	scripts: {
		install: 'hutch install',
		// HMR when Vite is up (see scripts/stage-dev.sh / `just run`); else bundled SPA fallback.
		dev: 'hutch electrobun prepare && hutch electrobun dev --watch',
		// Alias — same as dev; kept for docs and habit.
		'dev:hmr': 'hutch electrobun prepare && hutch electrobun dev --watch',
		build:
			'hutch electrobun prepare && pnpm --dir .. run build:desktop && hutch electrobun build --env=stable'
	},
	electrobun: {
		version: '2.0.2-beta.27'
	}
};
