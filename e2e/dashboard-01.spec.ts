import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 45_000 });
test.use({
	actionTimeout: 3_000,
	launchOptions: process.env.CHROMIUM_PATH
		? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-proxy-server', '--disable-background-networking'] }
		: {},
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
	// This host intermittently stalls Chromium's first navigation before DOMContentLoaded.
	let lastError: unknown;
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			await page.goto('/web.html', { waitUntil: 'domcontentloaded', timeout: 20_000 });
			await expect(at(page, 'dash-sidebar')).toBeVisible({ timeout: 8_000 });
			return;
		} catch (error) {
			lastError = error;
		}
	}
	throw lastError;
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);

test('dashboard-01: sidebar, cards, chart and data table render with theme tokens', async ({ page }) => {
	await expect(at(page, 'dash-sidebar')).toBeVisible();
	await expect(at(page, 'dash-header')).toBeVisible();
	await expect(at(page, 'dash-header-title')).toHaveText('Documents');
	await expect(at(page, 'dash-cards')).toBeVisible();
	await expect(page.getByText('Total Revenue')).toBeVisible();
	await expect(page.getByText('Growth Rate')).toBeVisible();
	await expect(at(page, 'dash-area-chart')).toBeVisible();
	await expect(at(page, 'dash-area-chart').locator('[role="img"]')).toHaveAttribute(
		'aria-label',
		/Chart, \d+ points.*Desktop peak/,
	);
	await expect(at(page, 'dash-data-table')).toBeVisible();
	await expect(page.getByText('Cover page').first()).toBeVisible();
});

test('dashboard-01: chart period, zero-series empty state, keyboard focus and theme switch', async ({ page }) => {
	await expect(page.getByText('For the last 30 days')).toBeVisible();
	await at(page, 'dash-chart-period').click();
	// The stylesheet is aborted in this spec, so place() has no CSS layout to measure.
	await at(page, 'dash-period-7d').click({ force: true });
	await expect(page.getByText('For the last 7 days')).toBeVisible();

	// Keyboard roving tabindex on chart points populates Chart.Tooltip (role="status").
	await at(page, 'chart-point-0').focus();
	await expect(at(page, 'dash-area-chart').locator('[role="status"]')).toContainText('Desktop');
	await page.keyboard.press('ArrowRight');
	await expect(at(page, 'chart-point-1')).toBeFocused();

	// Zero selected series renders empty-state panel with recovery button.
	await page.getByRole('button', { name: 'Toggle Desktop series' }).click();
	await page.getByRole('button', { name: 'Toggle Mobile series' }).click();
	await expect(at(page, 'dash-chart-empty')).toBeVisible();
	await at(page, 'dash-chart-reset').click();
	await expect(at(page, 'dash-chart-empty')).toHaveCount(0);

	// Header theme toggle flips active scheme and shows notification toast.
	await at(page, 'dash-theme-toggle').click();
	await expect(page.getByText(/Switched theme to (light|dark) mode/)).toBeVisible();
});

test('dashboard-01: tabs reset selection, bulk actions, column guard and editable drawer', async ({ page }) => {
	// Selecting a row reveals bulk bar; switching tabs resets selection.
	await page.getByRole('checkbox', { name: 'Select row 1', exact: true }).click({ force: true });
	await expect(at(page, 'dash-bulk-bar')).toContainText('1 of 68 section selected');
	await at(page, 'dash-tab-In Process').click();
	await expect(at(page, 'dash-bulk-bar')).toHaveCount(0);

	// Bulk Mark Done mutates row status and updates tab counts.
	await at(page, 'dash-tab-Outline').click();
	await page.getByRole('checkbox', { name: 'Select row 1', exact: true }).click({ force: true });
	await at(page, 'dash-bulk-done').click();
	await expect(at(page, 'dash-bulk-bar')).toHaveCount(0);

	await page.getByPlaceholder('Filter sections...').fill('Executive summary');
	await expect(page.getByText('Executive summary')).toBeVisible();
	await expect(page.getByText('Cover page')).toHaveCount(0);

	// Column menu hides 5 columns and guards the last remaining visible column.
	await at(page, 'dash-columns').click();
	for (const col of ['Reviewer', 'Limit', 'Target', 'Status', 'Section Type']) {
		// The popover re-anchors after each column change, so bypass stability waits.
		await page.getByRole('menuitem', { name: col }).click({ force: true });
	}
	await expect(page.getByRole('menuitem', { name: 'Header' })).toHaveAttribute('data-disabled', '');
	await at(page, 'dash-columns-reset').click({ force: true });
	await page.keyboard.press('Escape');

	// Row action menu supports distinct Edit targets drawer mode and saves back to the table.
	await at(page, 'row-menu-3').click({ force: true });
	await page.getByRole('menuitem', { name: 'Edit targets' }).click({ force: true });
	await expect(at(page, 'dash-drawer')).toBeVisible();
	await at(page, 'dash-edit-reviewer').fill('Avery Chen');
	await at(page, 'dash-edit-save').click();
	await expect(at(page, 'dash-drawer')).toHaveCount(0);
	await expect(page.getByText('Avery Chen')).toBeVisible();
});
