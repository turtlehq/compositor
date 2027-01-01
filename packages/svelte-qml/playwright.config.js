/** @type {import('@playwright/test').PlaywrightTestConfig} */
export default {
	testDir: 'e2e',
	timeout: 60_000,
	use: {
		baseURL: 'http://127.0.0.1:4173',
		trace: 'off'
	},
	webServer: {
		command: 'node build.mjs --web --serve',
		url: 'http://127.0.0.1:4173/web.html',
		reuseExistingServer: true,
		timeout: 120_000
	}
};