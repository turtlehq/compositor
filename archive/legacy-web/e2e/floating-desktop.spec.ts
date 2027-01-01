import { expect, test } from '@playwright/test';
import { addFloatingWorkspace } from './helpers/workspace';

test.describe('floating desktop host', () => {
	test('chooser → editor preset → one draggable window chrome', async ({ page }) => {
		await page.addInitScript(() => {
			localStorage.clear();
		});
		await page.goto('/');
		await page.waitForLoadState('networkidle');

		const host = await addFloatingWorkspace(page);

		const frame = host.locator('.floating-frame');
		await expect(frame).toHaveCount(1);
		await expect(frame.getByRole('button', { name: /Close/i })).toBeVisible();
	});
});
