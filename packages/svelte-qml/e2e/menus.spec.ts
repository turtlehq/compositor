import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_menus.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/MenusApp.svelte', OUT_DIR: 'dist/menus-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/menus-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replace('+', '\\+')}( |$)`), { timeout: 2_000 });
const marked = (page: Page, name: string) => expect(at(page, name)).toHaveAttribute('data-highlighted', '');

test('a menu opens, chooses and gives the focus back', async ({ page }) => {
	await at(page, 'trigger').click();
	await expect(page.getByRole('menu', { name: 'Menu' })).toBeVisible();
	await says(page, 'done=in');
	const [trigger, panel] = [(await at(page, 'trigger').boundingBox())!, (await at(page, 'panel').boundingBox())!];
	expect(panel.x).toBeCloseTo(trigger.x, 0);
	expect(panel.y).toBeCloseTo(trigger.y + trigger.height + 4, 0);
	await expect(page.getByRole('group', { name: 'Edit' })).toBeVisible();
	await at(page, 'wrap').click();
	await says(page, 'wrap=false');
	await expect(at(page, 'wrap')).toHaveAttribute('aria-checked', 'false');
	await at(page, 'pane-right').click();
	await says(page, 'panes=left+right');
	await at(page, 'size-l').click();
	await says(page, 'size=l');
	await says(page, 'open=true');
	await at(page, 'paste').click();
	await says(page, 'last=paste');
	await expect(at(page, 'panel')).toHaveCount(0);
	await says(page, 'done=out');
	await expect(at(page, 'trigger')).toBeFocused();
	await at(page, 'trigger').click();
	await at(page, 'after').click();
	await says(page, 'open=false');
	await says(page, 'outside=1');
	await expect(at(page, 'after')).toBeFocused();
});

test('a menu by keyboard, and its submenu', async ({ page }) => {
	await at(page, 'trigger').press('Enter');
	await expect(at(page, 'copy')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(at(page, 'paste')).toBeFocused();
	await page.keyboard.press('s');
	await expect(at(page, 'share')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(at(page, 'mail')).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(at(page, 'share')).toBeFocused();
	await says(page, 'sub=false');
	await page.keyboard.press('Enter');
	await expect(at(page, 'mail')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(at(page, 'share')).toBeFocused();
	await says(page, 'open=true');
	await page.keyboard.press('Space');
	await expect(at(page, 'mail')).toBeFocused();
	await says(page, 'sub=true');
	await page.keyboard.press('Space');
	await says(page, 'last=mail');
	await says(page, 'open=false');
	await expect(at(page, 'trigger')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(at(page, 'copy')).toBeFocused();
	await page.keyboard.press('Tab');
	await says(page, 'open=false');
	await expect(at(page, 'bar-file')).toBeFocused();
});

test('a submenu by pointer', async ({ page }) => {
	await at(page, 'trigger').click();
	await at(page, 'copy').hover();
	await marked(page, 'copy');
	await at(page, 'share').hover();
	await expect(at(page, 'share-panel')).toBeVisible();
	const link = (await at(page, 'link').boundingBox())!;
	await page.mouse.move(link.x + 10, link.y + 12, { steps: 8 });
	await marked(page, 'link');
	await marked(page, 'share');
	await at(page, 'copy').hover();
	await says(page, 'sub=false');
	await at(page, 'share').click();
	await at(page, 'link').click();
	await says(page, 'last=link');
	await says(page, 'open=false');
});

test('menubar', async ({ page }) => {
	await at(page, 'bar-file').click();
	await expect(at(page, 'file-panel')).toBeVisible();
	await at(page, 'bar-view').hover();
	await says(page, 'bar=view');
	await page.keyboard.press('ArrowRight');
	await expect(at(page, 'help-one')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(at(page, 'file-one')).toBeFocused();
	await expect(at(page, 'help-panel')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await says(page, 'bar=');
	await expect(at(page, 'bar-file')).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(at(page, 'bar-help')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await says(page, 'last=help-one');
});

test('context menu', async ({ page }) => {
	const area = at(page, 'area');
	await area.click({ button: 'right', position: { x: 60, y: 20 } });
	const [around, panel] = [(await area.boundingBox())!, (await at(page, 'context-panel').boundingBox())!];
	expect(panel.x).toBeCloseTo(around.x + 60, 0);
	expect(panel.y).toBeCloseTo(around.y + 20, 0);
	await at(page, 'here').click();
	await says(page, 'last=here');
	await area.click({ button: 'right', position: { x: 60, y: 20 } });
	await area.click({ button: 'right', position: { x: 300, y: 50 } });
	await expect.poll(async () => (await at(page, 'context-panel').boundingBox())!.x).toBeCloseTo(around.x + 300, 0);
	await page.keyboard.press('Escape');
	await expect(at(page, 'context-panel')).toHaveCount(0);
});
