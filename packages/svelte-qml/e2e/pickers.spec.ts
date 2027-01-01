import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000, viewport: { width: 700, height: 700 } });

// The same page as test/qml/tst_pickers.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/PickersApp.svelte', OUT_DIR: 'dist/pickers-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/pickers-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
	await expect(at(page, 'after')).toBeVisible();
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replaceAll('+', '\\+')}( |$)`), { timeout: 2_000 });
const gone = (page: Page, name: string) => expect(at(page, name)).toHaveCount(0);
const focused = (page: Page, name: string) => expect(at(page, name)).toBeFocused();
const box = async (page: Page, name: string) => (await at(page, name).boundingBox())!;
const away = (page: Page) => page.mouse.move(690, 690);
const keys = (page: Page) => async (...names: string[]) => {
	for (const name of names) await page.keyboard.press(name);
};

test('popover', async ({ page }) => {
	await at(page, 'pop').click();
	await focused(page, 'inside');
	const [panel, trigger] = [await box(page, 'panel'), await box(page, 'pop')];
	expect(panel.x).toBe(trigger.x);
	await expect(at(page, 'panel')).toHaveAttribute('data-state', 'open');
	await expect(at(page, 'panel')).toHaveAttribute('data-side', 'bottom');
	expect(await at(page, 'panel').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--bits-popover-anchor-width'))).toBe('64px');
	await page.keyboard.type('ab');
	await expect(at(page, 'inside')).toHaveValue('ab');
	await page.keyboard.press('Tab');
	await focused(page, 'close');
	await page.keyboard.press('Tab');
	await focused(page, 'inside');
	await at(page, 'close').click();
	// It stays until it has gone out of sight.
	await expect(at(page, 'panel')).toHaveAttribute('data-ending-style', '', { timeout: 140 });
	await gone(page, 'panel');
	await focused(page, 'pop');
	await expect(at(page, 'state')).toContainText('log=in,out');
	await page.keyboard.press('Enter');
	await focused(page, 'inside');
	await page.keyboard.press('Escape');
	await focused(page, 'pop');
	await gone(page, 'panel');
	await at(page, 'pop').click();
	await expect(at(page, 'panel')).toBeVisible();
	await at(page, 'pop').click();
	await gone(page, 'panel');
	await at(page, 'pop').click();
	await focused(page, 'inside');
	await at(page, 'field').click();
	await gone(page, 'panel');
	await focused(page, 'field');
});

test('popover by hover', async ({ page }) => {
	await at(page, 'field').focus();
	await at(page, 'peek').hover();
	await expect(at(page, 'peek-panel')).toBeVisible();
	await focused(page, 'field');
	await at(page, 'look').hover();
	await page.waitForTimeout(250);
	await says(page, 'peek=true');
	await away(page);
	await gone(page, 'peek-panel');
	await at(page, 'peek').hover();
	await says(page, 'peek=true');
	await at(page, 'peek').click();
	await focused(page, 'look');
	await away(page);
	await page.waitForTimeout(250);
	await says(page, 'peek=true');
	await at(page, 'peek').click();
	await gone(page, 'peek-panel');
});

test('tooltip', async ({ page }) => {
	await at(page, 'one').hover();
	await gone(page, 'one-tip');
	await expect(page.getByRole('tooltip')).toHaveText('About one');
	await expect(at(page, 'one')).toHaveAttribute('data-state', 'delayed-open');
	await expect(at(page, 'one')).toHaveAttribute('aria-describedby', (await at(page, 'one-tip').getAttribute('id'))!);
	await at(page, 'two').hover();
	await expect(at(page, 'two')).toHaveAttribute('data-state', 'instant-open');
	await gone(page, 'one-tip');
	const two = await box(page, 'two');
	await page.mouse.move(two.x + 30, two.y + 1);
	await page.mouse.move(two.x + 30, two.y - 3);
	await at(page, 'two-tip').hover();
	await page.waitForTimeout(300);
	await says(page, 'tip=two');
	await away(page);
	await says(page, 'tip=');
	await page.waitForTimeout(400);
	await at(page, 'one').hover();
	await page.waitForTimeout(150);
	await away(page);
	await page.waitForTimeout(400);
	await says(page, 'tip=');
	await at(page, 'one').hover();
	await says(page, 'tip=one');
	await at(page, 'one').click();
	await says(page, 'tip=');
	await away(page);
	await at(page, 'after').focus();
	await at(page, 'one').focus();
	await says(page, 'tip=one');
	await page.keyboard.press('Escape');
	await says(page, 'tip=');
});

test('a tooltip that several triggers share', async ({ page }) => {
	await at(page, 'x').hover();
	await expect(at(page, 'about')).toHaveText('x');
	const left = (await box(page, 'shared')).x;
	await at(page, 'y').hover();
	await expect(at(page, 'about')).toHaveText('y');
	await expect.poll(async () => (await box(page, 'shared')).x).toBeGreaterThan(left);
	await away(page);
	await gone(page, 'shared');
});

test('command by keyboard', async ({ page }) => {
	const press = keys(page);
	await says(page, 'marked=Apple');
	await at(page, 'search').focus();
	await press('ArrowDown');
	await says(page, 'marked=Cacao');
	await expect(at(page, 'search')).toHaveAttribute('aria-activedescendant', (await at(page, 'cacao').getAttribute('id'))!);
	await press('ArrowDown');
	await says(page, 'marked=Calendar');
	await press('ArrowUp', 'End', 'ArrowDown');
	await says(page, 'marked=Car');
	await expect(at(page, 'car')).toBeInViewport({ ratio: 0.9 });
	await press('Home', 'Alt+ArrowDown');
	await says(page, 'marked=Calendar');
	await press('Home', 'Control+j');
	await says(page, 'marked=Cacao');
	await page.keyboard.type('car');
	await says(page, 'marked=Car');
	for (const name of ['apple', 'line', 'bread']) await gone(page, name);
	const y = async (name: string) => (await box(page, name)).y;
	expect(await y('car')).toBeLessThan(await y('calendar'));
	expect(await y('calendar')).toBeLessThan(await y('cacao'));
	await press('ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter');
	await expect(at(page, 'state')).toContainText('log=cacao');
	await page.keyboard.type('x');
	await expect(at(page, 'empty')).toBeVisible();
	await expect(at(page, 'group-a')).toBeHidden();
	await says(page, 'marked=');
	await at(page, 'search').fill('');
	await page.keyboard.type('sum');
	await press('Enter');
	await expect(at(page, 'state')).toContainText('log=cacao,calculator');
	await at(page, 'search').fill('');
	await says(page, 'marked=Apple');
	expect(await y('cacao')).toBeLessThan(await y('calendar'));
});

test('command by pointer', async ({ page }) => {
	await at(page, 'cacao').hover();
	await says(page, 'marked=Cacao');
	await at(page, 'bread').hover();
	await says(page, 'marked=Cacao');
	await at(page, 'cacao').click();
	await expect(at(page, 'state')).toContainText('log=cacao');
	await at(page, 'fewer').click();
	await says(page, 'marked=Apple');
});

test('command as a grid', async ({ page }) => {
	const press = keys(page);
	await at(page, 'grid').focus();
	for (const [key, cell] of [['ArrowRight', 'b1'], ['ArrowDown', 'a3'], ['ArrowDown', 'a1'], ['ArrowDown', 'a2'], ['ArrowRight', 'c2'], ['ArrowUp', 'c1']]) {
		await press(key);
		await says(page, `cell=${cell}`);
	}
	expect((await box(page, 'b1')).y).toBe((await box(page, 'a1')).y);
});

test('slider', async ({ page }) => {
	const press = keys(page);
	const from = async (name: string, slider: string) => (await box(page, name)).x - (await box(page, slider)).x;
	expect(await from('vol-thumb', 'vol')).toBe(80);
	expect((await box(page, 'vol-range')).width).toBe(88);
	await page.getByRole('slider', { name: 'Volume' }).focus();
	await press('ArrowRight', 'ArrowDown', 'End');
	await says(page, 'vol=100');
	expect(await from('vol-thumb', 'vol')).toBe(200);
	await press('Home');
	const { x, y } = await box(page, 'vol');
	await page.mouse.move(x + 54, y + 8);
	await page.mouse.down();
	await says(page, 'vol=25');
	await focused(page, 'vol-thumb');
	await page.mouse.move(x + 108, y + 30);
	await says(page, 'vol=50');
	await page.mouse.move(690, y + 30);
	await says(page, 'vol=100');
	await page.mouse.up();
	await expect(at(page, 'state')).toContainText('log=vol41,vol40,vol100,vol0,vol100');
});

test('a slider with two thumbs, one with a list of steps, and one that stands', async ({ page }) => {
	const press = keys(page);
	const span = await box(page, 'span');
	expect((await box(page, 'span-range')).width).toBe(80);
	await page.mouse.move(span.x + 162, span.y + 8);
	await page.mouse.down();
	await says(page, 'span=20+75');
	await page.mouse.move(span.x + 100, span.y + 8);
	await page.mouse.move(span.x + 22, span.y + 8);
	await says(page, 'span=10+20');
	await focused(page, 'span-0');
	await page.mouse.up();
	await press('ArrowRight');
	await says(page, 'span=11+20');

	await at(page, 'size-thumb').focus();
	await press('ArrowRight', 'ArrowRight');
	await says(page, 'size=50');
	await at(page, 'size').click({ position: { x: 180, y: 8 } });
	await says(page, 'size=100');
	const size = await box(page, 'size');
	expect((await box(page, 'tick-10')).x - size.x).toBe(8);
	expect((await box(page, 'tick-100')).x - size.x).toBe(206);

	const tall = await box(page, 'tall');
	expect((await box(page, 'tall-thumb')).y - tall.y).toBe(52);
	await at(page, 'tall-thumb').focus();
	await press('ArrowUp', 'ArrowRight');
	await says(page, 'tall=3');
	await at(page, 'tall').click({ position: { x: 8, y: 118 } });
	await says(page, 'tall=0');
});

test('a combobox made of a popover and a command', async ({ page }) => {
	await at(page, 'fruit').click();
	await focused(page, 'fruit-search');
	await page.keyboard.type('ch');
	await page.keyboard.press('Enter');
	await says(page, 'fruit=Cherry');
	await gone(page, 'fruit-panel');
	await focused(page, 'fruit');
	await at(page, 'fruit').click();
	await at(page, 'fruit-Banana').click();
	await says(page, 'fruit=Banana');
});
