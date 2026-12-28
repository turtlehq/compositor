import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 25_000 });
test.use({
	actionTimeout: 3_000,
	launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
});

test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], {
		env: { ...process.env, APP: 'examples/dashboard-01/App.svelte', OUT_DIR: 'dist/dashboard-01-web' },
	});
});
test.beforeEach(async ({ page }) => {
	// Behavior spec: skip the CDN stylesheet so tests do not wait on the network.
	await page.route('**/cdn.tailwindcss.com**', (route) => route.abort());
	await page.route('**/dist/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/dashboard-01-web/web.mjs', contentType: 'text/javascript' }),
	);
	await page.goto('/web.html', { waitUntil: 'domcontentloaded' });
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);

test('dashboard-01: sidebar, cards, chart and data table render', async ({ page }) => {
	await expect(at(page, 'dash-sidebar')).toBeVisible();
	await expect(at(page, 'dash-header')).toBeVisible();
	await expect(at(page, 'dash-cards')).toBeVisible();
	await expect(page.getByText('Total Revenue')).toBeVisible();
	await expect(page.getByText('Growth Rate')).toBeVisible();
	await expect(at(page, 'dash-area-chart')).toBeVisible();
	await expect(at(page, 'dash-data-table')).toBeVisible();
	await expect(page.getByText('Cover page').first()).toBeVisible();
});

test('dashboard-01: chart period and series toggles', async ({ page }) => {
	await expect(page.getByText('For the last 30 days')).toBeVisible();
	await at(page, 'dash-chart-period').click();
	// The stylesheet is aborted in this spec, so place() has no CSS layout to measure.
	await at(page, 'dash-period-7d').click({ force: true });
	await expect(page.getByText('For the last 7 days')).toBeVisible();
	await page.getByRole('button', { name: 'Desktop', exact: true }).click();
	await expect(at(page, 'dash-area-chart')).toBeVisible();
	await page.getByRole('button', { name: 'Desktop', exact: true }).click();
	await expect(at(page, 'dash-area-chart')).toBeVisible();
});

test('dashboard-01: tabs, filter, column visibility and row drawer', async ({ page }) => {
	await at(page, 'dash-tab-In Process').click();
	await expect(at(page, 'dash-data-table')).toBeVisible();
	await at(page, 'dash-tab-Outline').click();
	await page.getByPlaceholder('Filter sections...').fill('Executive summary');
	await expect(page.getByText('Executive summary')).toBeVisible();
	await expect(page.getByText('Cover page')).toHaveCount(0);

	await at(page, 'dash-columns').click();
	await page.getByRole('menuitem', { name: 'Reviewer' }).click();
	await page.keyboard.press('Escape');

	await at(page, 'row-menu-3').click();
	await page.getByText('View details').click();
	await expect(at(page, 'dash-drawer')).toBeVisible();
	await expect(page.getByText('Executive summary', { exact: true }).first()).toBeVisible();
});
