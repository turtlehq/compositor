import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_dialogs.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/DialogsApp.svelte', OUT_DIR: 'dist/dialogs-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/dialogs-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const log = (page: Page, what: string) => expect(at(page, 'state')).toContainText(new RegExp(`log=${what}$`), { timeout: 2_000 });

test('opens, closes and gives the focus back', async ({ page }) => {
	await at(page, 'trigger').click();
	await expect(page.getByRole('dialog', { name: 'Your settings', exact: true })).toHaveAccessibleDescription('Change them here');
	await expect(at(page, 'first')).toBeFocused();
	await log(page, 'opened,here');
	await page.keyboard.press('Escape');
	await expect(at(page, 'dialog')).toHaveCount(0);
	await log(page, 'opened,here,closed,gone');
	await expect(at(page, 'trigger')).toBeFocused();
	await at(page, 'trigger').click();
	await at(page, 'title').click();
	await at(page, 'close').click();
	await expect(at(page, 'dialog')).toHaveCount(0);
	await at(page, 'trigger').click();
	const behind = (await at(page, 'behind').boundingBox())!;
	await page.mouse.click(behind.x + 5, behind.y + 5);
	await expect(at(page, 'dialog')).toHaveCount(0);
	await expect(at(page, 'state')).not.toContainText('behind');
});

test('Tab stays in the last one opened', async ({ page }) => {
	await at(page, 'trigger').press('Enter');
	await expect(at(page, 'first')).toBeFocused();
	for (const name of ['more', 'close', 'first']) {
		await page.keyboard.press('Tab');
		await expect(at(page, name)).toBeFocused();
	}
	await at(page, 'more').click();
	await expect(at(page, 'deep')).toBeFocused();
	await expect(at(page, 'dialog')).toHaveAttribute('data-nested-open', '');
	await page.keyboard.press('Tab');
	await expect(at(page, 'deep')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(at(page, 'inner')).toHaveCount(0);
	await expect(at(page, 'more')).toBeFocused();
	await expect(at(page, 'dialog')).toBeVisible();
	await expect(at(page, 'dialog')).not.toHaveAttribute('data-nested-open', '');
	await page.keyboard.press('Escape');
	await expect(at(page, 'trigger')).toBeFocused();
});

test('an alert waits for an answer', async ({ page }) => {
	await at(page, 'ask').click();
	const alert = page.getByRole('alertdialog', { name: 'Delete it?' });
	await expect(alert).toBeFocused();
	await page.mouse.click(5, 300);
	await page.waitForTimeout(250);
	await expect(alert).toBeVisible();
	await at(page, 'action').click();
	await log(page, 'deleted');
	await expect(alert).toBeVisible();
	await at(page, 'cancel').click();
	await expect(alert).toHaveCount(0);
	await expect(at(page, 'ask')).toBeFocused();
	await at(page, 'ask').click();
	await page.keyboard.press('Escape');
	await expect(alert).toHaveCount(0);
});

test('the app may refuse', async ({ page }) => {
	await at(page, 'polite').click();
	await expect(at(page, 'stays')).toBeVisible();
	await expect(at(page, 'polite')).toBeFocused();
	await page.keyboard.press('Escape');
	await page.mouse.click(5, 300);
	await log(page, 'escape,outside');
	await expect(at(page, 'stays')).toBeVisible();
});
