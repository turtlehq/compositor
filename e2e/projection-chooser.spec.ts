import { expect, test, type Page } from '@playwright/test';
import { openNewWorkspaceChooser, workspaceTablist } from './helpers/workspace';

async function openChooser(page: Page) {
	await page.goto('/');
	await expect(workspaceTablist(page)).toBeVisible();
	const before = await workspaceTablist(page).getByRole('tab').count();
	const chooser = await openNewWorkspaceChooser(page);
	return { chooser, before };
}

test.describe('Compositor projection chooser keyboard', () => {
	test('arrow keys on both axes move the selection and skip disabled modes', async ({ page }) => {
		const { chooser } = await openChooser(page);
		const tiling = chooser.getByRole('radio', { name: /^Tiling/ });
		const floating = chooser.getByRole('radio', { name: /^Floating/ });

		await tiling.focus();
		for (const [key, target] of [
			['ArrowRight', floating],
			['ArrowLeft', tiling],
			['ArrowDown', floating],
			['ArrowUp', tiling],
			// Wraps past the disabled modes.
			['ArrowLeft', floating]
		] as const) {
			await page.keyboard.press(key);
			await expect(target).toBeFocused();
			await expect(target).toBeChecked();
		}
	});

	test('Tab goes from Tiling to its presets without changing the mode', async ({ page }) => {
		const { chooser } = await openChooser(page);
		await page.keyboard.press('Tab');
		const tiling = chooser.getByRole('radio', { name: /^Tiling/ });
		await expect(tiling).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(chooser.getByRole('radio', { name: /^Split editors/ })).toBeFocused();
		await expect(tiling).toBeChecked();
	});

	test('Enter on a card continues with the focused preset', async ({ page }) => {
		const { chooser } = await openChooser(page);
		await chooser.getByRole('radio', { name: /^Floating/ }).click();
		await page.keyboard.press('Tab');
		await expect(chooser.getByRole('radio', { name: /^Editor window/ })).toBeFocused();
		await page.keyboard.press('ArrowLeft');
		await expect(chooser.getByRole('radio', { name: /^Empty desktop/ })).toBeChecked();
		await page.keyboard.press('Enter');

		const host = page.getByRole('application', { name: 'Floating desktop' });
		await expect(host).toBeVisible();
		await expect(host.locator('.floating-frame')).toHaveCount(0);
	});

	test('Enter on Cancel cancels', async ({ page }) => {
		const { chooser, before } = await openChooser(page);
		await chooser.getByRole('button', { name: 'Cancel' }).focus();
		await page.keyboard.press('Enter');
		await expect(chooser).toHaveCount(0);
		await expect(workspaceTablist(page).getByRole('tab')).toHaveCount(before);
	});

	test('Escape cancels from a card', async ({ page }) => {
		const { chooser, before } = await openChooser(page);
		await chooser.getByRole('radio', { name: /^Tiling/ }).focus();
		await page.keyboard.press('Escape');
		await expect(chooser).toHaveCount(0);
		await expect(workspaceTablist(page).getByRole('tab')).toHaveCount(before);
	});
});
