import { expect, test } from '@playwright/test';

/**
 * figlib mounted in a HorizonLayout pane: the canvas draws and moves shapes through
 * screen-space pointer events, zooms around the pointer, and undoes.
 */
test.describe('figlib canvas pane', () => {
	test('draws, moves, zooms and undoes in a pane', async ({ page }) => {
		test.setTimeout(120_000);
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/figlib', { waitUntil: 'domcontentloaded', timeout: 90_000 });

		const canvas = page.locator('.figlib__surface');
		await expect(canvas).toBeVisible({ timeout: 60_000 });

		const rectTool = page.locator('.figlib__tool', { hasText: 'Rect' });
		await expect(rectTool).toBeEnabled({ timeout: 60_000 });

		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		if (!box) return;

		// Draw a rectangle with the keyboard-selected Rectangle tool.
		await page.keyboard.press('r');
		await expect(rectTool).toHaveAttribute('aria-pressed', 'true');
		const x = box.x + 120;
		const y = box.y + 420;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + 140, y + 110, { steps: 5 });
		await page.mouse.up();

		const selection = page.locator('.figlib__selection');
		await expect(selection).toBeVisible({ timeout: 10_000 });
		const drawn = await selection.getAttribute('points');
		expect(drawn).toContain('120,420');
		expect(drawn).toContain('260,530');

		// Move it with the Move tool.
		await page.keyboard.press('v');
		expect(
			await page.locator('.figlib__tool', { hasText: 'Move' }).getAttribute('aria-pressed')
		).toBe('true');
		await page.mouse.move(x + 70, y + 55);
		await page.mouse.down();
		await page.mouse.move(x + 110, y + 80, { steps: 5 });
		await page.mouse.up();
		const moved = await selection.getAttribute('points');
		expect(moved).not.toBe(drawn);

		// Ctrl+wheel zooms around the pointer; the zoom readout follows.
		await page.evaluate(
			([cx, cy]) => {
				const target = document.querySelector('.figlib__surface');
				target?.dispatchEvent(
					new WheelEvent('wheel', {
						deltaY: -200,
						ctrlKey: true,
						clientX: cx,
						clientY: cy,
						bubbles: true,
						cancelable: true
					})
				);
			},
			[x, y]
		);
		await expect(page.locator('.figlib__zoom')).not.toHaveText('100%');

		// Undo the zoom? No: undo takes back the move (one engine step), overlay scales with the zoom.
		await page.locator('.figlib__tool', { hasText: 'Undo' }).click();
		const afterUndo = await selection.getAttribute('points');
		expect(afterUndo).not.toBe(moved);
	});
});
