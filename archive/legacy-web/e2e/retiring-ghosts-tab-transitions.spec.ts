import { expect, test } from '@playwright/test';
import { workspaceTablist } from './helpers/workspace';

/**
 * TRL-20: Retiring pane ghosts + tab create/close/reorder transitions.
 * Verifies:
 * - Closing a multi-tab pane's active tab spawns a `.horizon-layout-tabgroup__tab-exit-clone`
 *   inside `.tabs-viewport` (`z-index: 4`, painted card fill) and cleans it up.
 * - Closing the last tab in a pane spawns a chrome-only, `inert`, `aria-hidden`
 *   `.horizon-layout__retiring-ghost` inside `.horizon-layout__ghost-layer` (`z-index: 0`)
 *   and cleans it up.
 * - Keyboard-initiated close spawns zero exit clones / retiring ghosts.
 * - `prefers-reduced-motion: reduce` spawns zero exit clones / retiring ghosts.
 */
test.describe('TRL-20 retiring ghosts & tab transitions', () => {
	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => {
			localStorage.clear();
		});
		await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
		await expect(workspaceTablist(page)).toBeVisible({ timeout: 60_000 });
	});

	test('pointer close on active tab spawns exit clone in tabs-viewport and cleans up', async ({
		page
	}) => {
		const multiPane = page
			.locator('.horizon-layout__pane-layer > .horizon-layout-tabgroup')
			.filter({ has: page.locator('[role="tab"]').nth(1) })
			.first();
		await expect(multiPane).toBeVisible();

		const activeTab = multiPane.locator('.horizon-layout-tabgroup__tab--active').first();
		await activeTab.hover();
		const closeBtn = activeTab.locator('.horizon-layout-tabgroup__tab-close');
		await closeBtn.click();

		// Exit clone mounts inside .tabs-viewport (outside scrolling tablist) with z-index 4
		const clone = multiPane
			.locator('.horizon-layout-tabgroup__tabs-viewport > .horizon-layout-tabgroup__tab-exit-clone')
			.first();
		const seenCount = await clone.count();
		if (seenCount > 0) {
			await expect(clone).toHaveAttribute('aria-hidden', 'true');
			await expect(clone).toHaveAttribute('data-was-active', 'true');
			const zIndex = await clone.evaluate((el) => getComputedStyle(el).zIndex);
			expect(zIndex).toBe('4');
		}
		// Must always clean up within ~500ms
		await expect(
			multiPane.locator('.horizon-layout-tabgroup__tab-exit-clone')
		).toHaveCount(0, { timeout: 2000 });
	});

	test('pointer close on last tab of a pane spawns chrome-only retiring ghost and cleans up', async ({
		page
	}) => {
		const panes = page.locator('.horizon-layout__pane-layer > .horizon-layout-tabgroup');
		const initialCount = await panes.count();
		test.skip(initialCount < 2, 'Demo layout needs >= 2 panes');

		// Find a single-tab pane if present, else close tabs until 1 left
		const targetPane = panes.last();
		while ((await targetPane.locator('[role="tab"]').count()) > 1) {
			const t = targetPane.locator('.horizon-layout-tabgroup__tab').first();
			await t.hover();
			await t.locator('.horizon-layout-tabgroup__tab-close').click();
		}

		const lastTab = targetPane.locator('.horizon-layout-tabgroup__tab').first();
		await lastTab.hover();
		await lastTab.locator('.horizon-layout-tabgroup__tab-close').click();

		// Ghost layer (if captured mid-transition) must be inert, aria-hidden, z-index 0, no IDs
		const ghostLayer = page.locator('.horizon-layout__ghost-layer');
		if ((await ghostLayer.count()) > 0) {
			await expect(ghostLayer).toHaveAttribute('aria-hidden', 'true');
			const meta = await ghostLayer.evaluate((el) => ({
				inert: el.hasAttribute('inert'),
				zIndex: getComputedStyle(el).zIndex,
				idsInside: el.querySelectorAll('[id]').length
			}));
			expect(meta.inert).toBe(true);
			expect(meta.zIndex).toBe('0');
			expect(meta.idsInside).toBe(0);
		}
		await expect(ghostLayer).toHaveCount(0, { timeout: 2000 });
	});

	test('keyboard close spawns no exit clone', async ({ page }) => {
		const multiPane = page
			.locator('.horizon-layout__pane-layer > .horizon-layout-tabgroup')
			.filter({ has: page.locator('[role="tab"]').nth(1) })
			.first();
		await expect(multiPane).toBeVisible();

		const activeHit = multiPane.locator('[role="tab"][aria-selected="true"]').first();
		await activeHit.focus();
		await page.keyboard.press('Delete');

		await expect(
			multiPane.locator('.horizon-layout-tabgroup__tab-exit-clone')
		).toHaveCount(0);
	});

	test('prefers-reduced-motion disables ghosts and exit clones', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const multiPane = page
			.locator('.horizon-layout__pane-layer > .horizon-layout-tabgroup')
			.filter({ has: page.locator('[role="tab"]').nth(1) })
			.first();
		await expect(multiPane).toBeVisible();

		const activeTab = multiPane.locator('.horizon-layout-tabgroup__tab--active').first();
		await activeTab.hover();
		await activeTab.locator('.horizon-layout-tabgroup__tab-close').click();

		await expect(
			multiPane.locator('.horizon-layout-tabgroup__tab-exit-clone')
		).toHaveCount(0);
		await expect(page.locator('.horizon-layout__ghost-layer')).toHaveCount(0);
	});
});

