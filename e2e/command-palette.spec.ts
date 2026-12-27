import { expect, test } from '@playwright/test';

// Regression: the search query was bound to the Command's *selected item* value, so
// auto-selecting the first item filtered the list to nothing and looped forever.
test('command palette opens with results, filters, and closes', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await page.keyboard.press('Control+k');

	const input = page.getByPlaceholder('Type a command or search…');
	const items = page.locator('[data-slot="command-item"]');
	await expect(input).toBeVisible();
	await expect(items.first()).toBeVisible();
	await expect(input).toHaveValue('');
	const total = await items.count();

	await page.keyboard.press('ArrowDown');
	await expect(input).toHaveValue('');
	await expect(items).toHaveCount(total);

	await input.fill('theme');
	await expect(items.first()).toBeVisible();
	expect(await items.count()).toBeLessThan(total);

	await page.keyboard.press('Escape');
	await expect(input).toBeHidden();
	expect(errors).toEqual([]);
});
