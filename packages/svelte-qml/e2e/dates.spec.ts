import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 40_000 });
test.use({ actionTimeout: 8_000 });

test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/DatesApp.svelte', OUT_DIR: 'dist/dates-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1300, height: 900 });
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/dates-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) => expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what}( |$)`), { timeout: 8_000 });
const shows = (page: Page, name: string, text: string) => expect(at(page, name)).toHaveText(text, { timeout: 8_000 });
const focused = (page: Page, name: string) => expect(at(page, name)).toBeFocused({ timeout: 8_000 });
const type = (page: Page, text: string) => page.keyboard.type(text);

test('typing a date', async ({ page }) => {
	await shows(page, 'day-month', 'mm'); await shows(page, 'day-year', 'yyyy');
	await at(page, 'day-label').click(); await focused(page, 'day-month');
	await type(page, '8'); await shows(page, 'day-month', '08'); await focused(page, 'day-day');
	await type(page, '31'); await focused(page, 'day-year'); await says(page, 'day=');
	await type(page, '2026'); await says(page, 'day=2026-08-31'); await says(page, 'changes=4');
	const month = at(page, 'day-month');
	await month.click(); await type(page, '2'); await shows(page, 'day-day', '28'); await says(page, 'day=2026-02-28');
	await expect(month).toHaveAttribute('aria-valuetext', '2 - February');
	await page.keyboard.press('ArrowLeft'); await focused(page, 'day-month');
	await page.keyboard.press('ArrowDown'); await says(page, 'day=2026-01-28'); await page.keyboard.press('ArrowDown'); await says(page, 'day=2026-12-28');
});

test('taking digits away, and clearing', async ({ page }) => {
	const back = () => page.keyboard.press('Backspace');
	await at(page, 'day-month').click(); await type(page, '12'); await type(page, '5'); await focused(page, 'day-year'); await back(); await focused(page, 'day-day');
	await back(); await shows(page, 'day-day', 'dd'); await back(); await focused(page, 'day-month');
	await page.keyboard.press('ArrowRight'); await type(page, '7'); await type(page, '1999'); await says(page, 'day=1999-12-07'); await says(page, 'wrong=min');
	await expect(at(page, 'day-input')).toHaveAttribute('data-invalid', '');
	await at(page, 'clear').click(); await says(page, 'day='); await shows(page, 'day-year', 'yyyy');
});

test('German order, twelve hours and seconds', async ({ page }) => {
	await at(page, 'german-day').click(); await type(page, '4'); await focused(page, 'german-month'); await type(page, '12'); await focused(page, 'german-year');
	await says(page, 'german=2026-12-04'); await type(page, '5'); await page.keyboard.press('ArrowUp'); await says(page, 'german=2026-12-04');
	await shows(page, 'moment-hour', '03'); await shows(page, 'moment-dayPeriod', 'PM');
	await at(page, 'moment-dayPeriod').click(); await type(page, 'a'); await says(page, 'moment=2026-03-09T03:04:00'); await type(page, 'p');
	await at(page, 'moment-hour').click(); await type(page, '12'); await says(page, 'moment=2026-03-09T12:04:00');
	await at(page, 'moment-hour').click(); await page.keyboard.press('ArrowDown'); await says(page, 'moment=2026-03-09T11:04:00'); await shows(page, 'moment-dayPeriod', 'AM');
	await at(page, 'time-hour').click(); await type(page, '00'); await type(page, '7'); await type(page, '59'); await says(page, 'time=00:07:59');
});

test('only the keys of a segment are kept from the page', async ({ page }) => {
	await page.evaluate(() => {
		(window as any).kept = [];
		window.addEventListener('keydown', (event) => event.defaultPrevented && (window as any).kept.push(event.key));
	});
	await at(page, 'day-month').click();
	for (const key of ['F2', 'Escape', 'x', 'ArrowUp', '1', 'Backspace']) await page.keyboard.press(key);
	expect(await page.evaluate(() => (window as any).kept)).toEqual(['ArrowUp', '1', 'Backspace']);
	await focused(page, 'day-month');
});

test('ranges', async ({ page }) => {
	await at(page, 'span-start-month').click(); await type(page, '1'); await page.keyboard.press('ArrowRight'); await type(page, '5'); await type(page, '2026');
	await focused(page, 'span-end-month'); await says(page, 'span=2026-01-05/'); await type(page, '262026'); await says(page, 'span=2026-01-05/2026-02-06');
	await at(page, 'hours-start-hour').click(); await type(page, '930'); await says(page, 'hours=09:30:00/');
	await page.keyboard.press('ArrowRight'); await type(page, '500p'); await says(page, 'hours=09:30:00/17:00:00');
});

test('the pickers', async ({ page }) => {
	await at(page, 'pick-trigger').click(); await says(page, 'open=true'); await focused(page, 'pick-day-10');
	await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await says(page, 'pick=2026-11-11'); await says(page, 'open=false');
	await shows(page, 'pick-day', '11'); await focused(page, 'pick-trigger');
	await page.keyboard.press('ArrowLeft'); await focused(page, 'pick-year'); await at(page, 'pick-month').click(); await type(page, '4'); await says(page, 'pick=2026-04-11');
	await at(page, 'picks-trigger').click(); await focused(page, 'picks-day-10');
	await at(page, 'picks-day-12').click(); await says(page, 'picks=2026-11-12/'); await at(page, 'picks-day-9').click(); await says(page, 'picks=2026-11-09/2026-11-12');
	await expect(at(page, 'picks-day-10')).toHaveCount(0);
});
