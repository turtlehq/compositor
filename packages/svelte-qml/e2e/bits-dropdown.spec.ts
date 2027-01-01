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

test('Bits dialog has accessible name from title', async ({ page }) => {
	await page.goto('/web.html');
	await page.getByRole('button', { name: 'Bits' }).click();
	await page.getByRole('button', { name: 'Dialog' }).click();
	const dialog = page.getByRole('dialog', { name: 'Bits Dialog' });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByText('Mounted in portal with Tab trap')).toBeVisible();
});

async function dialogPaint(page: import('@playwright/test').Page) {
	await page.getByRole('button', { name: 'Bits' }).click();
	await page.getByRole('button', { name: 'Dialog' }).click();
	const dialog = page.getByRole('dialog', { name: 'Bits Dialog' });
	await expect(dialog).toBeVisible();
	await expect.poll(async () => dialog.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toMatch(/\/ 0\)$/);
	return dialog.evaluate((el) => {
		const s = getComputedStyle(el);
		return {
			filter: s.backdropFilter || (s as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter || '',
			bg: s.backgroundColor,
		};
	});
}

test('glass dialog is frosted, and ?no-glass draws the plain panel', async ({ page }) => {
	await page.goto('/web.html');
	const frosted = await dialogPaint(page);
	expect(frosted.filter).toMatch(/blur/);

	await page.goto('/web.html?no-glass');
	const plain = await dialogPaint(page);
	expect(plain.filter === 'none' || plain.filter === '').toBeTruthy();
	expect(plain.bg).not.toMatch(/\/ 0\)$/);
	expect(plain.bg).not.toBe('rgba(0, 0, 0, 0)');
});