import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: false,
	workers: 1,
	retries: process.env.AGENT_SMOKE ? 1 : 0,
	reporter: 'list',
	use: {
		...devices['Desktop Chrome'],
		baseURL: 'http://127.0.0.1:7777'
	},
	webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
		? undefined
		: {
				command: 'pnpm dev',
				url: 'http://127.0.0.1:7777/',
				// Local Stage/`pnpm dev` often already owns 7777 — never spawn a second Vite.
				reuseExistingServer: true,
				timeout: 240_000
			}
});
