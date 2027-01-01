import { expect, test } from '@playwright/test';

/**
 * Terminal-in-pane: the xterm surface mounts in the dock pane, the Bun PTY
 * bridge is reachable over the same-origin `/api/terminal` WS, typed commands
 * run, and the fit follows a layout resize.
 */
test.describe('terminal pane', () => {
	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => localStorage.clear());
	});

	test('PTY shell mounts in the terminal pane, runs a command, and refits on resize', async ({
		page
	}) => {
		test.setTimeout(120_000);
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });

		const pane = page.locator('.terminal-pane');
		await expect(pane).toBeVisible({ timeout: 60_000 });
		await expect(pane.locator('.xterm')).toBeVisible({ timeout: 30_000 });

		// Focus lands in xterm's helper textarea → shortcut context resolves as terminal.
		await pane.locator('.terminal-pane__host').click();
		await expect(page.locator('.xterm-helper-textarea')).toBeFocused({ timeout: 10_000 });

		await page.keyboard.type('echo TERM_E2E_$((20+22))');
		await page.keyboard.press('Enter');
		await expect(pane.locator('.xterm-rows')).toContainText('TERM_E2E_42', { timeout: 30_000 });

		// No offline/exited overlay while the shell is alive.
		await expect(pane.locator('.terminal-pane__status')).toHaveCount(0);

		// Shrink the viewport: the pane reflows and xterm refits its columns.
		const screen = pane.locator('.xterm-screen');
		const before = await screen.boundingBox();
		expect(before).not.toBeNull();
		await page.setViewportSize({ width: 1000, height: 760 });
		await expect
			.poll(
				async () => {
					const box = await screen.boundingBox();
					return box ? Math.round(box.width) : 0;
				},
				{ timeout: 10_000 }
			)
			.not.toBe(Math.round(before?.width ?? 0));
		await expect(pane.locator('.terminal-pane__status')).toHaveCount(0);
	});
});
