/** @type {import('@playwright/test').PlaywrightTestConfig} */
export default {
	testDir: 'e2e',
	testMatch: /horizon-web\.spec\.ts/,
	timeout: 60_000,
	use: {
		baseURL: 'http://127.0.0.1:4176',
		trace: 'off'
	},
	webServer: {
		command: 'PORT=4176 node build.mjs --web --serve-only',
		url: 'http://127.0.0.1:4176/examples/horizon/web.html',
		reuseExistingServer: true,
		timeout: 30_000
	}
};
