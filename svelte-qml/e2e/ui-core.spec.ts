import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_ui_core.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], {
		env: { ...process.env, APP: 'test/qml/UiCoreApp.svelte', OUT_DIR: 'dist/ui-core-web' },
	});
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/ui-core-web/web.mjs', contentType: 'text/javascript' }),
	);
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replace('+', '\\+')}( |$)`), { timeout: 2_000 });

test('static and interactive Batch 2 components', async ({ page }) => {
	for (const name of [
		'badge-def',
		'badge-out',
		'ui-spinner',
		'ui-kbd',
		'ui-bg',
		'alert-def',
		'alert-dest',
		'ui-breadcrumb',
		'ui-card',
		'ui-table',
		'ui-empty',
		'ui-items',
	]) {
		const box = await at(page, name).boundingBox();
		expect(box && box.width > 0 && box.height > 0, `${name} is visible`).toBeTruthy();
	}
	await expect(at(page, 'ui-spinner')).toHaveAttribute('role', 'status');

	const thA = (await at(page, 'th-a').boundingBox())!;
	const thB = (await at(page, 'th-b').boundingBox())!;
	expect(Math.abs(thA.width - thB.width)).toBeLessThanOrEqual(2);

	await at(page, 'bc-home').click();
	await says(page, 'crumbs=1');
	await at(page, 'item-act').click();
	await says(page, 'items=1');

	await at(page, 'ig-input').fill('go');
	await says(page, 'query=go');
	await at(page, 'ig-clear').click();
	await says(page, 'query=');

	await at(page, 'fld-label').click();
	await expect(at(page, 'fld-email')).toBeFocused();
	await expect(at(page, 'fld-error')).toHaveCount(0);
	await at(page, 'err-btn').click();
	await says(page, 'err=true');
	await expect(at(page, 'fld-error')).toContainText('Invalid email');
});

test('sonner toast opens in portal and action dismisses', async ({ page }) => {
	await at(page, 'toast-btn').click();
	const portal = page.locator('#portal-root');
	await expect(portal.getByText('Saved')).toBeVisible();
	await expect(portal.getByText('All good')).toBeVisible();
	await portal.getByRole('button', { name: 'Undo' }).click();
	await says(page, 'undone=1');
	await expect(portal.getByText('Saved')).toHaveCount(0);
});

test('resizable panes resize by keyboard', async ({ page }) => {
	await expect
		.poll(async () => (await at(page, 'pane-a').boundingBox())!.width)
		.toBeGreaterThanOrEqual(194);
	await expect
		.poll(async () => (await at(page, 'pane-a').boundingBox())!.width)
		.toBeLessThanOrEqual(198);

	await at(page, 'pane-handle').focus();
	await page.keyboard.press('ArrowRight');
	await says(page, 'pane=55');
	await expect
		.poll(async () => (await at(page, 'pane-a').boundingBox())!.width)
		.toBeGreaterThanOrEqual(214);
	await expect
		.poll(async () => (await at(page, 'pane-a').boundingBox())!.width)
		.toBeLessThanOrEqual(218);

	await page.keyboard.press('ArrowLeft');
	await says(page, 'pane=50');
});

