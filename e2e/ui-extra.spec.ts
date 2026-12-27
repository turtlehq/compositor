import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 20_000 });
test.use({ actionTimeout: 3_000 });

test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], {
		env: { ...process.env, APP: 'test/qml/UiExtraApp.svelte', OUT_DIR: 'dist/ui-extra-web' },
	});
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/ui-extra-web/web.mjs', contentType: 'text/javascript' }),
	);
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replace('+', '\\+')}( |$)`), { timeout: 2_000 });

test('drawer and native select', async ({ page }) => {
	await at(page, 'drawer-open').click();
	await says(page, 'drawer=true');
	await expect(page.getByText('Sheet Drawer')).toBeVisible();
	await at(page, 'drawer-close').click();
	await says(page, 'drawer=false');
	await expect(at(page, 'drawer-content')).toHaveCount(0);

	await at(page, 'fruit-select').click();
	await page.getByText('Banana').click();
	await says(page, 'fruit=banana');
});

test('carousel and charts', async ({ page }) => {
	await says(page, 'slide=0');
	await at(page, 'car-next').click();
	await says(page, 'slide=1');
	await at(page, 'car-next').click();
	await says(page, 'slide=2');
	await at(page, 'car-prev').click();
	await says(page, 'slide=1');

	const bar = (await at(page, 'chart-bar').boundingBox())!;
	const area = (await at(page, 'chart-area').boundingBox())!;
	expect(bar.width).toBeGreaterThan(0);
	expect(bar.height).toBeGreaterThan(0);
	expect(area.width).toBeGreaterThan(0);
	expect(area.height).toBeGreaterThan(0);
	await expect(at(page, 'chart-area').locator('svg path').first()).toBeAttached();
});

test('data table and form', async ({ page }) => {
	await expect(at(page, 'dt-page-info')).toContainText('Page 1 of 2');
	await at(page, 'dt-sort-name').click();
	await expect(page.getByText('Ada')).toBeVisible();
	await at(page, 'dt-select-2').click();
	await says(page, 'sel=2');
	await at(page, 'dt-next').click();
	await expect(at(page, 'dt-page-info')).toContainText('Page 2 of 2');
	await at(page, 'dt-filter').fill('ada');
	await expect(at(page, 'dt-page-info')).toContainText('Page 1 of 1');
	await expect(page.getByText('Ada')).toBeVisible();

	await at(page, 'form-submit').click();
	await expect(at(page, 'form-email-error')).toContainText('Email is required');
	await at(page, 'form-email').fill('a@b.com');
	await at(page, 'form-submit').click();
	await says(page, 'submitted=1');
	await expect(at(page, 'form-email-error')).toHaveCount(0);
});

