import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_navigation.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/NavigationApp.svelte', OUT_DIR: 'dist/navigation-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/navigation-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replace('+', '\\+')}( |$)`), { timeout: 2_000 });
const away = (page: Page) => page.mouse.move(600, 500);

test('a navigation menu by pointer', async ({ page }) => {
	await at(page, 'products').hover();
	await says(page, 'value=products');
	const size = async (name: string) => (await at(page, name).boundingBox())!;
	await expect.poll(async () => (await size('viewport')).width).toBe((await size('products-panel')).width);
	await expect.poll(async () => (await size('viewport')).height).toBe((await size('products-panel')).height);
	await expect.poll(async () => (await size('indicator')).x).toBe((await size('products')).x);
	await at(page, 'products').click();
	await says(page, 'value=products');
	await at(page, 'help').hover();
	await says(page, 'value=help');
	await expect(at(page, 'help-panel')).toHaveAttribute('data-motion', 'from-end');
	await expect(at(page, 'products-panel')).toHaveCount(0);
	await at(page, 'Call').hover();
	await page.waitForTimeout(400);
	await says(page, 'value=help');
	await at(page, 'Call').click();
	await expect(at(page, 'state')).toContainText('log=Call');
	await expect(at(page, 'viewport')).toHaveCount(0);
	await at(page, 'products').hover();
	await says(page, 'value=products');
	await away(page);
	await says(page, 'value=');
	await expect(at(page, 'indicator')).toHaveCount(0);
});

test('one that opens by a press, with a menu in it', async ({ page }) => {
	await at(page, 'more').hover();
	await page.waitForTimeout(250);
	await says(page, 'other=');
	await at(page, 'more').click();
	await expect(at(page, 'one-panel')).toBeVisible();
	await at(page, 'two').hover();
	await says(page, 'inner=two');
	await at(page, 'two-link').click();
	await says(page, 'other=');
	await expect(at(page, 'more-panel')).toHaveCount(0);
	await at(page, 'more').click();
	await at(page, 'after').click();
	await says(page, 'other=');
});

test('a navigation menu by keyboard', async ({ page }) => {
	await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
	const press = async (key: string, name: string) => {
		await page.keyboard.press(key);
		await expect(at(page, name)).toBeFocused();
	};
	await at(page, 'products').focus();
	await press('ArrowRight', 'help');
	await press('ArrowRight', 'home');
	await press('ArrowLeft', 'help');
	await press('ArrowLeft', 'products');
	await page.keyboard.press('Enter');
	await expect(at(page, 'products-panel')).toBeVisible();
	await press('ArrowDown', 'Phones');
	await press('ArrowDown', 'Tablets');
	await press('ArrowUp', 'Phones');
	await press('Shift+Tab', 'products');
	await press('Tab', 'Phones');
	await press('Tab', 'Tablets');
	await press('Tab', 'Watches');
	await press('Tab', 'help');
	await says(page, 'value=');
	await page.keyboard.press('Enter');
	await expect(at(page, 'help-panel')).toBeVisible();
	await press('ArrowDown', 'Chat');
	await press('Escape', 'help');
	await says(page, 'value=');
});

test('link preview', async ({ page }) => {
	await at(page, 'link').hover();
	await expect(at(page, 'preview')).toBeVisible();
	await at(page, 'follow').hover();
	await page.waitForTimeout(300);
	await at(page, 'follow').click();
	await expect(at(page, 'state')).toContainText('log=follow');
	await away(page);
	await expect(at(page, 'preview')).toHaveCount(0);
	await at(page, 'after').click();
	await page.keyboard.press('Shift+Tab');
	await expect(at(page, 'link')).toBeFocused();
	await expect(at(page, 'preview')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(at(page, 'preview')).toHaveCount(0);
});
