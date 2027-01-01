import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 40_000 });
test.use({ actionTimeout: 8_000 });

test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/CalendarApp.svelte', OUT_DIR: 'dist/calendar-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1100, height: 900 });
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/calendar-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replaceAll('+', '\\+')}( |$)`), { timeout: 8_000 });
const reads = (page: Page, name: string, text: string) => expect(at(page, name)).toHaveText(text, { timeout: 8_000 });
const press = async (page: Page, ...names: string[]) => {
	for (const name of names) await at(page, name).click({ force: true });
};

test('choosing a day', async ({ page }) => {
	await press(page, 'one-3-11'); await says(page, 'one=2026-03-11'); await says(page, 'changes=1');
	const day = at(page, 'one-3-11');
	await expect(day).toHaveAttribute('aria-label', 'Wednesday, March 11, 2026'); await expect(day).toHaveAttribute('data-selected', '');
	await press(page, 'one-3-11'); await says(page, 'one='); await says(page, 'changes=2');
	await press(page, 'one-3-18', 'one-3-14', 'one-out-4-1'); await says(page, 'one='); await says(page, 'changes=2');
	await press(page, 'lock', 'one-3-11'); await says(page, 'changes=2');
});

test('the months', async ({ page }) => {
	await reads(page, 'one-heading', 'March 2026'); await reads(page, 'one-weekday-0', 'S');
	await press(page, 'one-next'); await reads(page, 'one-heading', 'April 2026');
	await press(page, 'one-prev', 'one-prev', 'one-prev'); await reads(page, 'one-heading', 'February 2026');
	await press(page, 'german'); await reads(page, 'one-heading', 'Februar 2026'); await reads(page, 'one-weekday-0', 'M');
	await press(page, 'set'); await reads(page, 'one-heading', 'Juli 2026');
	await press(page, 'one-next'); await reads(page, 'one-heading', 'Juli 2026');
});

test('by keyboard', async ({ page }) => {
	const go = async (key: string, to: string) => {
		await page.keyboard.press(key);
		await expect(at(page, to)).toBeFocused();
	};
	await press(page, 'one-3-12'); await expect(at(page, 'one-3-12')).toBeFocused();
	await go('ArrowRight', 'one-3-13'); await go('ArrowRight', 'one-3-16'); await says(page, 'at=2026-03-16');
	await go('ArrowDown', 'one-3-23'); await go('ArrowUp', 'one-3-16'); await go('ArrowUp', 'one-3-9');
	await page.keyboard.press('Enter'); await says(page, 'one=2026-03-09'); await page.keyboard.press('Space'); await says(page, 'one=');
	await go('ArrowUp', 'one-3-2'); await go('ArrowLeft', 'one-2-27'); await reads(page, 'one-heading', 'February 2026');
	await go('ArrowDown', 'one-3-6'); await reads(page, 'one-heading', 'March 2026');
});

test('several days, two months and the time', async ({ page }) => {
	await press(page, 'many-3-3', 'many-3-5', 'many-3-4'); await says(page, 'many=3+5+4');
	await press(page, 'many-3-5'); await says(page, 'many=3+4'); await press(page, 'many-3-6', 'many-3-9'); await says(page, 'many=9');
	await press(page, 'many-3-9'); await says(page, 'many=');
	await reads(page, 'timed-heading', 'March - April 2026');
	await press(page, 'timed-4-7'); await says(page, 'timed=2026-04-07T14:30:00'); await reads(page, 'timed-heading', 'March - April 2026');
	await press(page, 'timed-next'); await reads(page, 'timed-heading', 'May - June 2026');
});

test('a range', async ({ page }) => {
	await press(page, 'span-3-12'); await says(page, 'span=2026-03-12/');
	await at(page, 'span-3-9').hover(); await expect(at(page, 'span-3-10')).toHaveAttribute('data-highlighted', '');
	await press(page, 'span-3-9'); await says(page, 'span=2026-03-09/2026-03-12');
	await expect(at(page, 'span-3-10')).toHaveAttribute('data-range-middle', '');
	await press(page, 'span-3-20'); await says(page, 'span=2026-03-20/');
	await press(page, 'span-3-3'); await says(page, 'span=2026-03-03/');
	await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await says(page, 'span=2026-03-03/2026-03-04');
	await press(page, 'span-3-4'); await says(page, 'span=/');
});

test('a chosen day has its color, today too', async ({ page }) => {
	const color = (name: string, day: number) =>
		at(page, name).getByRole('button', { name: `March ${day}, 2026` }).evaluate((el) => getComputedStyle(el).backgroundColor);
	const chosen = await color('styled', 10), end = await color('styled-range', 18), plain = await color('styled', 11);
	expect(chosen).not.toBe(plain); expect(end).toBe(chosen);
	for (const day of [10, 18]) {
		await page.clock.setFixedTime(new Date(2026, 2, day, 12)); await page.reload();
		await expect(at(page, day === 10 ? 'styled' : 'styled-range').getByRole('button').and(page.locator('[data-today]'))).toHaveCount(1);
		expect(await color(day === 10 ? 'styled' : 'styled-range', day)).toBe(chosen);
	}
});
