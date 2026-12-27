import { expect, type Page } from '@playwright/test';

/** Workspace strip (`role=tablist`, name Workspaces). */
export function workspaceTablist(page: Page) {
	return page.getByRole('tablist', { name: 'Workspaces' });
}

/**
 * Dots bar + `workspaceDotsHoverActions` hide the + control until the cluster is hovered.
 * Always use this before clicking workspace chrome actions in e2e.
 */
export async function revealWorkspaceBarActions(page: Page) {
	const bar = page.locator('.ws-bar');
	await bar.hover();
	// + is inside the tablist cluster; dots hover-actions hide it until the cluster is hovered.
	await workspaceTablist(page).hover();
}

export async function clickNewWorkspace(page: Page) {
	await expect(workspaceTablist(page)).toBeVisible();
	await page.waitForFunction(
		() =>
			typeof (window as Window & { __stageInvoke?: (id: string) => void }).__stageInvoke ===
			'function',
		{ timeout: 60_000 }
	);
	// Same path as the native shell menu — avoids dots hover-actions hiding + in Playwright.
	await page.evaluate(() => {
		(window as Window & { __stageInvoke?: (id: string) => void }).__stageInvoke!(
			'workspace.new'
		);
	});
}

/** Open projection chooser after + ; does not pick a mode. */
export async function openNewWorkspaceChooser(page: Page) {
	await clickNewWorkspace(page);
	const chooser = page.getByRole('dialog', { name: /Compositor projection/i });
	await expect(chooser).toBeVisible({ timeout: 30_000 });
	return page.locator('.projection-chooser');
}

/** Chooser → Floating → Continue; returns the floating desktop host region. */
export async function addFloatingWorkspace(page: Page) {
	const chooser = await openNewWorkspaceChooser(page);
	await chooser.getByRole('radio', { name: /Floating/i }).click();
	await chooser.getByRole('button', { name: 'Continue' }).click();

	const host = page.getByRole('application', { name: 'Floating desktop' });
	await expect(host).toBeVisible();
	return host;
}
