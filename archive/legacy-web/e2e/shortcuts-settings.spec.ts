import { expect, test, type Page } from '@playwright/test';
import { workspaceTablist } from './helpers/workspace';

async function openSettings(page: Page) {
	await page.waitForFunction(() => '__stageInvoke' in window, { timeout: 60_000 });
	await page.evaluate(() => {
		(window as Window & { __stageInvoke?: (id: string) => void }).__stageInvoke!('settings.open');
	});
	const dialog = page.getByRole('dialog', { name: 'Layout settings' });
	await expect(dialog).toBeVisible();
	return dialog;
}

test('shortcuts settings — record, conflict, search, unbind, reset', async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
	await expect(workspaceTablist(page)).toBeVisible({ timeout: 60_000 });
	const dialog = await openSettings(page);
	const row = (label: string) =>
		dialog.getByRole('listitem').filter({
			has: page.getByRole('button', { name: `Change shortcut for ${label}`, exact: true })
		});
	const recorder = (label: string) =>
		dialog.getByRole('button', { name: `Change shortcut for ${label}`, exact: true });

	// Defaults do not clash.
	await expect(dialog.getByText('also used by')).toHaveCount(0);

	// A bare key is refused and recording continues.
	await recorder('Next tab').click();
	await page.keyboard.press('j');
	await expect(row('Next tab')).toContainText('Include a modifier');

	// Recording a chord in use must not run its action (command palette).
	await page.keyboard.press('Control+k');
	await expect(recorder('Next tab')).toContainText('K');
	await expect(row('Next tab')).toContainText('also used by Command palette');
	await expect(page.getByRole('dialog')).toHaveCount(1);

	// Search filters; unbind drops aliases.
	await dialog.getByRole('searchbox', { name: 'Search shortcuts' }).fill('close tab');
	await expect(dialog.getByRole('listitem')).toHaveCount(1);
	await dialog.getByRole('button', { name: 'Unbind Close tab' }).click();
	await expect(recorder('Close tab')).toHaveText('Unbound');
	await expect(row('Close tab')).not.toContainText('or ');

	// Reset all covers shortcuts.
	await dialog.getByRole('button', { name: 'Reset all to defaults' }).click();
	await expect(recorder('Close tab')).not.toHaveText('Unbound');
	await dialog.getByRole('searchbox').fill('');
	await expect(row('Next tab')).not.toContainText('also used by');

	// App shortcuts are live again after recording.
	await dialog.getByRole('button', { name: 'Done' }).click();
	await page.keyboard.press('Control+k');
	await expect(page.getByRole('dialog')).toBeVisible();
});

test('Omarchy chords with Ctrl drive the layout', async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
	await expect(workspaceTablist(page)).toBeVisible({ timeout: 60_000 });
	await page.waitForFunction(() => '__stageInvoke' in window, { timeout: 60_000 });

	const groups = page.locator('.horizon-layout-tabgroup:visible');
	const before = await groups.count();
	await page.keyboard.press('Control+\\');
	await expect(groups).toHaveCount(before + 1);
	await page.keyboard.press('Control+Shift+\\');
	await expect(groups).toHaveCount(before + 2);
	await page.keyboard.press('Alt+x');
	await expect(groups).toHaveCount(before + 1);

	const left = page.getByRole('button', { name: 'Toggle left sidebar' });
	const pressed = await left.getAttribute('aria-pressed');
	await page.keyboard.press('Control+[');
	await expect(left).not.toHaveAttribute('aria-pressed', pressed!);
});

test('Super+arrow switches the focused pane', async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
	await expect(workspaceTablist(page)).toBeVisible({ timeout: 60_000 });
	await page.waitForFunction(() => '__stageInvoke' in window, { timeout: 60_000 });

	const demo = page.getByRole('tab', { name: 'Demo' });
	if (await demo.count()) await demo.click();

	const focusedPane = () =>
		page.locator('.ws-layer--active .horizon-layout-tabgroup[data-hl-pane-focused]');
	const groups = page.locator('.ws-layer--active .horizon-layout-tabgroup:visible');
	if ((await groups.count()) < 2) {
		await page.keyboard.press('Control+\\');
		await expect(groups).toHaveCount(2);
	}

	await groups.first().getByRole('tab').first().click();
	const start = await focusedPane().locator('[role=tab][aria-selected=true]').textContent();
	await page.keyboard.press('ControlOrMeta+ArrowRight');
	await expect
		.poll(async () => focusedPane().locator('[role=tab][aria-selected=true]').textContent())
		.not.toBe(start);
	await page.keyboard.press('ControlOrMeta+ArrowLeft');
	await expect
		.poll(async () => focusedPane().locator('[role=tab][aria-selected=true]').textContent())
		.toBe(start);
});

test('new tabs scroll into view; Super and Alt with , . switch and move tabs', async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
	await expect(workspaceTablist(page)).toBeVisible({ timeout: 60_000 });
	await page.waitForFunction(() => '__stageInvoke' in window, { timeout: 60_000 });

	const strip = page
		.getByRole('tablist', { name: 'Pane tabs' })
		.filter({ has: page.getByRole('tab', { name: /^Pane \d+/ }) });
	const active = strip.locator('[role=tab][aria-selected=true]');
	const expectActiveInView = () =>
		expect
			.poll(async () => {
				const [s, t] = [await strip.boundingBox(), await active.boundingBox()];
				return !!s && !!t && t.x >= s.x - 1 && t.x + t.width <= s.x + s.width + 1;
			})
			.toBe(true);

	for (let i = 0; i < 6; i++) {
		await page.keyboard.press('Control+t');
		await expectActiveInView();
	}

	const activeIndex = () =>
		strip
			.getByRole('tab')
			.evaluateAll((tabs) => tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
	const last = await activeIndex();
	const name = await active.textContent();
	await page.keyboard.press('ControlOrMeta+,');
	await expect.poll(activeIndex).toBe(last - 1);
	await expectActiveInView();
	await page.keyboard.press('ControlOrMeta+.');
	await expect.poll(activeIndex).toBe(last);
	await page.keyboard.press('Alt+,');
	await expect.poll(activeIndex).toBe(last - 1);
	await expect(active).toHaveText(name!);
	await page.keyboard.press('Alt+.');
	await expect.poll(activeIndex).toBe(last);
});

test('settings sliders show a filled range', async ({ page }) => {
	await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
	const dialog = await openSettings(page);
	await dialog.getByRole('button', { name: 'Panes & splits' }).click();
	const range = await dialog.locator('[data-slot=slider-range]').first().boundingBox();
	expect(range!.height).toBeGreaterThan(3);
	expect(range!.width).toBeGreaterThan(3);
});
