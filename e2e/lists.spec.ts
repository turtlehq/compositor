import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_lists.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/ListsApp.svelte', OUT_DIR: 'dist/lists-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/lists-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replace('+', '\\+')}( |$)`), { timeout: 2_000 });
const marked = (page: Page, name: string) => expect(at(page, name)).toHaveAttribute('data-highlighted', '');

test('a select by pointer', async ({ page }) => {
	await expect(at(page, 'value')).toHaveText('Pick one');
	await page.getByRole('combobox', { name: 'Fruit', exact: true }).click();
	await expect(page.getByRole('listbox')).toBeVisible();
	await marked(page, 'apple');
	await expect(at(page, 'trigger')).toBeFocused();
	await at(page, 'cherry').click({ force: true });
	await says(page, 'fruit=');
	await at(page, 'banana').click();
	await says(page, 'fruit=banana');
	await says(page, 'open=false');
	await expect(at(page, 'value')).toHaveText('Banana');
	await expect(at(page, 'trigger')).toBeFocused();
	await at(page, 'trigger').click();
	await expect(page.getByRole('option', { name: 'Banana *' })).toHaveAttribute('aria-selected', 'true');
	await at(page, 'after').click();
	await says(page, 'open=false');
});

test('a select by keyboard', async ({ page }) => {
	await at(page, 'trigger').press('ArrowDown');
	await marked(page, 'apple');
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
	await marked(page, 'date');
	await page.keyboard.press('g');
	await marked(page, 'grape');
	await expect(at(page, 'grape')).toBeInViewport({ ratio: 1 });
	await page.keyboard.press('Enter');
	await says(page, 'fruit=grape');
	await says(page, 'open=false');
	await page.keyboard.press('Space');
	await marked(page, 'grape');
	await expect(at(page, 'grape')).toBeInViewport({ ratio: 1 });
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Space');
	await says(page, 'fruit=honeydew');
	await page.keyboard.press('l');
	await says(page, 'fruit=lemon');
	await says(page, 'open=false');
	await page.waitForTimeout(500);
	await page.keyboard.press('Enter');
	await says(page, 'open=true');
	await page.keyboard.press('Tab');
	await says(page, 'open=false');
	await expect(at(page, 'many')).toBeFocused();
});

test('long lists, and several at once', async ({ page }) => {
	await at(page, 'trigger').click();
	await expect(at(page, 'up')).toHaveCount(0);
	await at(page, 'down').hover();
	await expect(at(page, 'down')).toHaveCount(0);
	await expect(at(page, 'mango')).toBeInViewport();
	await page.keyboard.press('Escape');
	await at(page, 'many').click();
	await at(page, 'tue').click();
	await says(page, 'many=mon+tue');
	await at(page, 'mon').click();
	await says(page, 'many=tue');
	await page.keyboard.press('Escape');
	await expect(at(page, 'late-value')).toHaveText('Fig');
	await at(page, 'late').click();
	await expect(at(page, 'late-fig')).toBeInViewport({ ratio: 1 });
});

test('combobox', async ({ page }) => {
	const input = page.getByRole('combobox', { name: 'Search fruit' });
	await input.click();
	await page.keyboard.type('ap');
	await marked(page, 'pick-apple'); await expect(at(page, 'pick-line')).toHaveAttribute('data-separator-root', '');
	await expect(at(page, 'pick-banana')).toHaveCount(0);
	await page.keyboard.press('ArrowDown');
	await marked(page, 'pick-apricot');
	const active = await input.getAttribute('aria-activedescendant');
	expect(await at(page, 'pick-apricot').getAttribute('id')).toBe(active);
	await page.keyboard.press('Enter');
	await says(page, 'pick=apricot');
	await expect(input).toHaveValue('Apricot');
	await at(page, 'button').click();
	await marked(page, 'pick-apricot');
	await expect(input).toBeFocused();
	await at(page, 'pick-date').click();
	await says(page, 'pick=date');
	await expect(input).toHaveValue('Date');
	await expect(input).toBeFocused();
	await page.keyboard.type('zz');
	await expect(at(page, 'none')).toBeVisible();
	await page.keyboard.press('Escape');
	await says(page, 'picking=false');
	await says(page, 'pick=date');
});
