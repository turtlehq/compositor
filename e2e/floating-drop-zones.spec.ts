import { expect, test } from '@playwright/test';
import { addFloatingWorkspace, revealWorkspaceBarActions, workspaceTablist } from './helpers/workspace';

test.describe('floating desktop — no stuck tab-drag wedges', () => {
	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => localStorage.clear());
		await page.goto('/');
		await page.waitForLoadState('networkidle');
	});

	test('uses horizon-layout tabgroup classes and idle frame has no drop chrome', async ({ page }) => {
		const host = await addFloatingWorkspace(page);
		const frame = host.locator('.floating-frame').first();
		await expect(frame).toBeVisible();

		const tabgroup = frame.locator('section.horizon-layout-tabgroup');
		await expect(tabgroup).toHaveCount(1);

		await expect(frame.locator('.horizon-layout-tabgroup__drop-zones')).toHaveCount(0);
		await expect(frame.locator('.horizon-layout-tabgroup__drop-zone')).toHaveCount(0);
		await expect(frame.locator('.floating-frame__pane.horizon-layout')).toHaveCount(1);

		const pane = frame.locator('.floating-frame__pane');
		await expect(pane).toHaveAttribute('data-surface', /.+/);
		await expect(pane).not.toHaveAttribute('data-dragging', 'true');

		await expect(frame.locator('.leaf')).toBeVisible();
		await expect(frame.locator('.horizon-layout-tabgroup__tab-bar')).toBeVisible();
	});

	test('after tiling tab-drag on Demo, floating desktop stays clean', async ({ page }) => {
		await revealWorkspaceBarActions(page);
		const workspaces = workspaceTablist(page);
		const demoTab = workspaces.getByRole('tab', { name: 'Demo', exact: true });
		await demoTab.click();

		const tilingTab = page.getByRole('tab', { name: 'HorizonLayout.svelte' }).first();
		await tilingTab.dragTo(page.locator('.demo-layout'));

		const host = await addFloatingWorkspace(page);
		const frame = host.locator('.floating-frame').first();
		await expect(frame).toBeVisible();

		await expect(frame.locator('.horizon-layout-tabgroup__drop-zones')).toHaveCount(0);
		await expect(frame.locator('.horizon-layout-tabgroup__drop-zone')).toHaveCount(0);

		const visibleWedges = await frame.locator('.horizon-layout-tabgroup__drop-zone').evaluateAll(
			(nodes) =>
				nodes.filter((n) => {
					const r = n.getBoundingClientRect();
					return r.width > 0 && r.height > 0;
				}).length
		);
		expect(visibleWedges).toBe(0);
	});

	test('CSS hides orphan drop-zone markup without data-dragging on layout root', async ({
		page
	}) => {
		const host = await addFloatingWorkspace(page);
		const frame = host.locator('.floating-frame').first();

		const hidden = await frame.evaluate(() => {
			const pane = document.querySelector('.floating-frame__pane.horizon-layout');
			const tg = document.querySelector('.floating-frame .horizon-layout-tabgroup');
			if (!pane || !tg) return null;
			pane.removeAttribute('data-dragging');
			const wrap = document.createElement('div');
			wrap.className = 'horizon-layout-tabgroup__drop-zones';
			const zone = document.createElement('div');
			zone.className =
				'horizon-layout-tabgroup__drop-zone horizon-layout-tabgroup__drop-zone--left';
			wrap.appendChild(zone);
			tg.appendChild(wrap);
			return getComputedStyle(wrap).display;
		});

		expect(hidden).toBe('none');
	});
});
