import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_controls.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/ControlsApp.svelte', OUT_DIR: 'dist/controls-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/controls-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replace('+', '\\+')}( |$)`), { timeout: 2_000 });

test('switch, label and checkboxes', async ({ page }) => {
	await says(page, 'refs=3');
	await page.getByRole('switch', { name: 'Wi-Fi' }).click();
	await says(page, 'wifi=true');
	await at(page, 'wifi-label').click();
	await says(page, 'wifi=false');
	await at(page, 'wifi').press('Space');
	await says(page, 'wifi=true');
	await expect(at(page, 'wifi')).toHaveAttribute('aria-checked', 'true');
	await at(page, 'agree').press('Enter');
	await says(page, 'agree=false');
	await expect(at(page, 'agree')).toHaveAttribute('aria-checked', 'false');
	await at(page, 'agree').press('Space');
	await says(page, 'agree=true');
	await at(page, 'some').click();
	await says(page, 'some=false');
	await at(page, 'tue').click();
	await says(page, 'days=mon+tue');
	await expect(page.getByRole('group', { name: 'Days' })).toBeVisible();
});

test('radios, toggles and tabs follow the arrow keys', async ({ page }) => {
	await at(page, 'plan-a').click();
	await page.keyboard.press('ArrowDown');
	await says(page, 'plan=b');
	await page.keyboard.press('ArrowRight');
	await says(page, 'plan=c');
	await expect(at(page, 'plan-c')).toBeFocused();
	await at(page, 'bold').click();
	await says(page, 'bold=true');
	await at(page, 'right').click();
	await page.keyboard.press('ArrowRight');
	await expect(at(page, 'left')).toBeFocused();
	await says(page, 'align=right');

	await at(page, 'name').fill('hi');
	await at(page, 'tab-one').click();
	await page.keyboard.press('ArrowRight');
	await says(page, 'tab=two');
	await expect(at(page, 'content-one')).toBeHidden();
	await at(page, 'early').click();
	await at(page, 'tab-one').click();
	await expect(at(page, 'name')).toHaveValue('hi');
	await page.keyboard.press('Home');
	await says(page, 'tab=zero');
});

test('a collapsible', async ({ page }) => {
	const more = at(page, 'more');
	await expect(at(page, 'more-body')).toHaveCount(0);
	await more.click(); await expect(at(page, 'more-body')).toBeVisible(); await says(page, 'told=o!');
	await expect(more).toHaveAttribute('aria-controls', (await at(page, 'more-body').getAttribute('id'))!);
	await more.press('Enter'); await expect(at(page, 'more-body')).toHaveCount(0); await says(page, 'told=o!c!');
	await expect(at(page, 'fixed')).toBeDisabled();
});

test('accordion, text and pictures', async ({ page }) => {
	await at(page, 'item-p').click();
	await expect(at(page, 'body-p')).toBeVisible();
	await at(page, 'item-q').click();
	await expect(at(page, 'body-p')).toHaveCount(0);
	await page.keyboard.press('ArrowUp');
	await expect(at(page, 'item-p')).toBeFocused();
	await at(page, 'item-y').click();
	await says(page, 'many=x+y');
	await at(page, 'note').fill('a');
	await says(page, 'note=a');
	await says(page, 'good=loaded');
	await says(page, 'bad=error');
	expect((await at(page, 'wide').boundingBox())!.height).toBeCloseTo(72, 0);
	await expect(page.getByRole('progressbar')).toHaveAttribute('data-indeterminate', '');
});

test('Tab stays inside an open dialog', async ({ page }) => {
	await page.unroute('**/dist/web.mjs*');
	await page.reload();
	await page.getByText('Bits', { exact: true }).first().click();
	await page.getByRole('button', { name: 'Dialog' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.locator(':focus')).toHaveCount(1);
	const seen = new Set<string>();
	for (let i = 0; i < 4; i++) {
		await page.keyboard.press('Tab');
		await expect(dialog.locator(':focus')).toHaveCount(1);
		seen.add(await page.evaluate(() => document.activeElement!.textContent!.trim()));
	}
	expect(seen.size).toBeGreaterThan(1);
});
