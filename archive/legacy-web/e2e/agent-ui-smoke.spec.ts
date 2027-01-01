import { expect, test } from '@playwright/test';
import { addFloatingWorkspace, workspaceTablist } from './helpers/workspace';

/**
 * Fast UI invariants for agent stop-hook smoke (scripts/agent-smoke.mjs).
 * Catches stuck tab-drag overlays, missing floating chrome, empty broken frames.
 */
test.describe('agent UI smoke', () => {
	test('floating desktop — tab chrome + no drag overlay + editor body', async ({ page }) => {
		test.setTimeout(120_000);
		await page.addInitScript(() => {
			localStorage.clear();
		});
		await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
		await expect(workspaceTablist(page)).toBeVisible({ timeout: 60_000 });

		const host = await addFloatingWorkspace(page);

		const frame = host.locator('.floating-frame').first();
		await expect(frame).toBeVisible();

		// Tab bar + demo editor content (not empty black wedges / stuck DnD overlay).
		await expect(frame.getByRole('button', { name: 'Pane actions' })).toBeVisible({
			timeout: 30_000
		});
		await expect(frame.getByRole('button', { name: /Close tab/i })).toBeVisible({
			timeout: 30_000
		});
		await expect(frame.locator('.horizon-layout-tabgroup__drop-zones')).toHaveCount(0);
		await expect(frame.locator('.leaf')).toContainText('HorizonLayout bind:config', {
			timeout: 30_000
		});
	});
});
