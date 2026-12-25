import { expect, test } from '@playwright/test';

test('Bits dropdown opens in portal, select dismisses, page stays usable', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));

	await page.goto('/web.html');
	await page.getByRole('button', { name: 'Bits' }).click();
	await page.getByRole('tab', { name: 'Menus & Split' }).click();
	await page.getByRole('button', { name: 'Dropdown' }).click();

	const portal = page.locator('#portal-root');
	await expect(portal.getByText('Duplicate')).toBeVisible();

	await portal.getByText('Duplicate').click();
	await expect(portal).toBeEmpty();
	await expect(page.getByRole('button', { name: 'Dropdown' })).toBeVisible();
	expect(errors).toEqual([]);
});