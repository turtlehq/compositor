import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 40_000 });
test.use({ actionTimeout: 8_000 });

function runWebBuild(env: NodeJS.ProcessEnv) {
	try {
		execFileSync(process.execPath, ['build.mjs', '--web', '--quiet'], {
			env,
			stdio: 'pipe'
		});
	} catch (error) {
		const err = error as { stdout?: Buffer; stderr?: Buffer; message?: string };
		if (err.stdout?.length) process.stderr.write(err.stdout);
		if (err.stderr?.length) process.stderr.write(err.stderr);
		throw error;
	}
}

let prodBuilt = false;
function ensureProdBundle() {
	if (prodBuilt) return;
	const prodEnv = { ...process.env, APP: '../../apps/compositor/src/App.svelte', OUT_DIR: 'dist/horizon-e2e-prod' };
	delete prodEnv.DEVTOOLS;
	runWebBuild(prodEnv);
	prodBuilt = true;
}

test.beforeAll(() => {
	runWebBuild({
		...process.env,
		DEVTOOLS: '1',
		APP: '../../apps/compositor/src/App.svelte',
		OUT_DIR: 'dist/horizon-e2e'
	});
});

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.route('**/dist/horizon/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/horizon-e2e/web.mjs', contentType: 'text/javascript' })
	);
	await page.goto('/apps/compositor/web.html');
	await expect(at(page, 'pane-p-main')).toBeVisible();
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const widthOf = async (page: Page, name: string) =>
	(await at(page, name).boundingBox())?.width ?? 0;
const countPrefix = (page: Page, prefix: string) =>
	page.locator(`[data-name^="${prefix}"]`).count();

test('pane fullscreen works from menu, context menu, shortcut, and Escape on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	// Pane ellipsis menu enters fullscreen, keeping tab-bar chrome.
	await at(page, 'pane-menu-p-main').click();
	await expect(at(page, 'pane-menu-fullscreen')).toBeVisible();
	await at(page, 'pane-menu-fullscreen').click();
	await expect(at(page, 'pane-p-top')).toHaveCount(0);
	await expect(at(page, 'pane-p-bot')).toHaveCount(0);
	await expect(at(page, 'tabbar-p-main')).toBeVisible();
	await expect(at(page, 'tab-v-main')).toBeVisible();
	await expect.poll(() => widthOf(page, 'pane-p-main')).toBeGreaterThan(900);

	// The menu row flips to exit and restores the split.
	await at(page, 'pane-menu-p-main').click();
	await expect(at(page, 'pane-menu-fullscreen')).toContainText('Exit pane fullscreen');
	await at(page, 'pane-menu-fullscreen').click();
	await expect(at(page, 'pane-p-top')).toBeVisible();
	await expect(at(page, 'pane-p-bot')).toBeVisible();
	await expect.poll(() => widthOf(page, 'pane-p-main')).toBeLessThan(700);

	// The pane header button toggles fullscreen between the pin and close buttons.
	const headerFullscreen = at(page, 'pane-fullscreen-p-main');
	await expect(headerFullscreen).toBeVisible();
	await expect(headerFullscreen).toHaveAttribute('aria-label', 'Pane fullscreen');
	await headerFullscreen.click();
	await expect(at(page, 'pane-p-top')).toHaveCount(0);
	await expect.poll(() => widthOf(page, 'pane-p-main')).toBeGreaterThan(900);
	await expect(headerFullscreen).toHaveAttribute('aria-label', 'Exit pane fullscreen');
	await headerFullscreen.click();
	await expect(at(page, 'pane-p-top')).toBeVisible();
	await expect.poll(() => widthOf(page, 'pane-p-main')).toBeLessThan(700);

	// Right-clicking a tab offers pane fullscreen; Escape exits.
	await at(page, 'tab-v-main').click({ button: 'right' });
	await expect(at(page, 'context-item-ctx-pane-fullscreen')).toContainText('Pane fullscreen');
	await at(page, 'context-item-ctx-pane-fullscreen').click();
	await expect(at(page, 'pane-p-top')).toHaveCount(0);
	await expect(at(page, 'tabbar-p-main')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(at(page, 'pane-p-top')).toBeVisible();

	// Alt+Shift+F toggles the focused pane.
	await page.keyboard.press('Alt+Shift+F');
	await expect(at(page, 'pane-p-top')).toHaveCount(0);
	await expect.poll(() => widthOf(page, 'pane-p-main')).toBeGreaterThan(900);
	await page.keyboard.press('Escape');
	await expect(at(page, 'pane-p-top')).toBeVisible();

	expect(errors).toEqual([]);
});

test('nested group pane fullscreen fills the group and exits with Escape on the web target', async ({
	page
}) => {
	await at(page, 'pane-menu-p-main').click();
	await expect(at(page, 'pane-menu-new-group')).toBeVisible();
	await at(page, 'pane-menu-new-group').click();
	await expect.poll(() => countPrefix(page, 'group-pane-gp-')).toBe(1);

	await page.locator('[data-name^="group-menu-gp-"]').first().click();
	await expect(at(page, 'group-pane-menu')).toBeVisible();
	await at(page, 'group-menu-split-down').click();
	await expect.poll(() => countPrefix(page, 'group-tabbar-')).toBe(2);

	await page.locator('[data-name^="group-menu-gp-"]').first().click();
	await expect(at(page, 'group-pane-menu')).toBeVisible();
	await expect(at(page, 'group-menu-fullscreen')).toBeVisible();
	await at(page, 'group-menu-fullscreen').click();
	await expect.poll(() => countPrefix(page, 'group-tabbar-')).toBe(1);
	await expect(at(page, 'pane-p-top')).toBeVisible();

	const pane = await page.locator('[data-name^="group-pane-gp-"]').first().boundingBox();
	const group = await page.locator('[data-name^="group-content-"]').first().boundingBox();
	expect(pane && group ? pane.width / group.width : 0).toBeGreaterThan(0.85);

	await page.keyboard.press('Escape');
	await expect.poll(() => countPrefix(page, 'group-tabbar-')).toBe(2);

	// Nested pane header icon toggles fullscreen too.
	const nestedFullscreen = page.locator('[data-name^="group-fullscreen-"]').first();
	await expect(nestedFullscreen).toBeVisible();
	await nestedFullscreen.click();
	await expect.poll(() => countPrefix(page, 'group-tabbar-')).toBe(1);
	await expect(page.locator('[data-name^="group-fullscreen-"]').first()).toHaveAttribute(
		'aria-label',
		'Exit pane fullscreen'
	);
	await page.locator('[data-name^="group-fullscreen-"]').first().click();
	await expect.poll(() => countPrefix(page, 'group-tabbar-')).toBe(2);
});

test('tab bars share workspace sizing and toolbar fields are borderless on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await page.emulateMedia({ colorScheme: 'dark' });
	await page.reload();
	await expect(at(page, 'pane-p-main')).toBeVisible();

	const heightOf = async (name: string) => (await at(page, name).boundingBox())?.height ?? 0;
	const boxOf = async (name: string) => (await at(page, name).boundingBox()) ?? null;
	const fontSizeOf = (name: string) =>
		at(page, name).evaluate((el) => getComputedStyle(el).fontSize);

	expect(await heightOf('ws-btn-1')).toBe(24);
	expect(await heightOf('tabbar-p-main')).toBe(24);
	expect(await heightOf('tab-v-main')).toBe(24);
	expect(await heightOf('telemetry-bar')).toBe(24);
	await expect(at(page, 'status-bar')).toHaveCount(0);
	expect(await at(page, 'telemetry-bar').locator('[data-name="btn-sidebar-left"]').count()).toBe(1);
	expect(await at(page, 'telemetry-bar').locator('[data-name="btn-sidebar-right"]').count()).toBe(1);
	expect(await at(page, 'telemetry-bar').locator('[data-name="top-stats"]').count()).toBe(1);
	const topBar = await boxOf('telemetry-bar');
	const workspace = await boxOf('workspace-area');
	const root = await boxOf('horizon-root');
	expect(topBar).not.toBeNull();
	expect(workspace).not.toBeNull();
	expect(root).not.toBeNull();
	expect(workspace!.y - (topBar!.y + topBar!.height)).toBeCloseTo(13, 1);
	expect(root!.y + root!.height - (workspace!.y + workspace!.height)).toBeCloseTo(13, 1);
	const rightToggle = await boxOf('btn-sidebar-right');
	expect(rightToggle).not.toBeNull();
	expect(topBar!.x + topBar!.width - (rightToggle!.x + rightToggle!.width)).toBeCloseTo(6, 0);
	for (const name of [
		'stat-fps-icon',
		'stat-frame-ms-icon',
		'stat-leaf-views-icon',
		'stat-panes-icon',
		'stat-tabs-icon',
		'stat-root-ratio-icon'
	]) {
		const icon = at(page, name);
		await expect(icon).toHaveCount(1);
		expect(await icon.evaluate((el) => el.tagName.toLowerCase())).toBe('svg');
	}
	const workspaceBlur = await at(page, 'wallpaper-blur').evaluate((el) => getComputedStyle(el).filter);
	expect(workspaceBlur).toContain('blur(');
	await expect.poll(() => fontSizeOf('tab-label-v-main')).toBe('11px');
	const workspaceFont = await at(page, 'ws-btn-1')
		.locator('span')
		.first()
		.evaluate((el) => getComputedStyle(el).fontSize);
	expect(workspaceFont).toBe('11px');

	const field = at(page, 'pane-toolbar-p-main-field');
	await expect(field).toBeVisible();
	const border = await field.evaluate((el) => {
		const s = getComputedStyle(el);
		return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth];
	});
	expect(border).toEqual(['0px', '0px', '0px', '0px']);

	const visibleBorder = (name: string) =>
		at(page, name).evaluate((el) => {
			const s = getComputedStyle(el);
			const widths = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat);
			const colors = [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor];
			return widths.some((width, i) => width > 0 && colors[i] !== 'rgba(0, 0, 0, 0)');
		});
	for (const name of ['stat-fps', 'ws-btn-1', 'tab-v-main', 'rail-workbench']) {
		// Tailwind's CDN applies utility classes after mount, so a borderless
		// element may briefly transition from the preflight default hairline.
		await expect.poll(() => visibleBorder(name), { message: `${name} has no visible border` }).toBe(false);
	}
	await at(page, 'btn-sidebar-left').click();
	await expect(at(page, 'nav-row-v-main')).toBeVisible();
	expect(await visibleBorder('nav-row-v-main')).toBe(false);

	const luma = (css: string) => {
		const m = css.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
		if (!m) return 0;
		const a = m[4] === undefined ? 1 : Number(m[4]);
		return ((0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255) * a;
	};
	const bgOf = (name: string) =>
		at(page, name).evaluate((el) => getComputedStyle(el).backgroundColor);
	const toolbarLuma = luma(await bgOf('pane-toolbar-p-main'));
	const wellLuma = luma(await bgOf('pane-well-p-main'));
	const pillLuma = luma(await bgOf('active-pill-p-main'));
	expect(toolbarLuma).toBeLessThan(wellLuma);
	expect(toolbarLuma).toBeLessThan(pillLuma);

	expect(errors).toEqual([]);
});

test('window tab motion follows the crossfade contract on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const slideX = async (name: string) =>
		at(page, name).evaluate((el) => {
			const transform = getComputedStyle(el).transform;
			if (!transform || transform === 'none') return 0;
			return new DOMMatrixReadOnly(transform).m41;
		});
	const tabShiftX = async (name: string) =>
		at(page, name).evaluate((el) => {
			const transform = getComputedStyle(el).transform;
			if (!transform || transform === 'none') return 0;
			return new DOMMatrixReadOnly(transform).m41;
		});
	const setTabGeometry = async (ms: number) => {
		await at(page, 'btn-settings').click();
		await expect(at(page, 'settings-dialog')).toBeVisible();
		await at(page, 'settings-nav-motion').click();
		await at(page, 'input-tab-geometry-ms').fill(String(ms));
		await at(page, 'settings-close').click();
		await expect(at(page, 'settings-dialog')).toHaveCount(0);
	};
	const setMotion = async (tier: 'full' | 'reduced' | 'none') => {
		await at(page, 'btn-settings').click();
		await expect(at(page, 'settings-dialog')).toBeVisible();
		await at(page, 'settings-nav-motion').click();
		await at(page, 'btn-motion-tier').click();
		await at(page, `btn-motion-tier-opt-${tier}`).click();
		await at(page, 'settings-close').click();
		await expect(at(page, 'settings-dialog')).toHaveCount(0);
	};
	const pillMidFlight = (fromName: string, toName: string) =>
		page.evaluate(
			([fromName, toName]) => {
				const pill = document.querySelector('[data-name="active-pill-p-main"]');
				const from = document.querySelector(`[data-name="${fromName}"]`);
				const to = document.querySelector(`[data-name="${toName}"]`);
				const viewport = document.querySelector('[data-name="tabviewport-p-main"]');
				if (!pill || !from || !to || !viewport) return false;
				const base = viewport.getBoundingClientRect().x;
				const x = pill.getBoundingClientRect().x - base;
				const a = from.getBoundingClientRect().x - base;
				const b = to.getBoundingClientRect().x - base;
				const lo = Math.min(a, b);
				const hi = Math.max(a, b);
				return x > lo + 0.5 && x < hi - 0.5;
			},
			[fromName, toName]
		);

	// Slow the shared tab clock so in-flight assertions are deterministic.
	await setTabGeometry(800);
	expect(await slideX('view-slide-v-main')).toBeCloseTo(0, 1);
	await at(page, 'tab-v-notes').click();
	// The active tab pill glides between tabs; it must hit an in-between x.
	await expect.poll(() => pillMidFlight('tab-v-main', 'tab-v-notes')).toBe(true);
	// Crossfade: outgoing nudges left and fades out while incoming nudges in from
	// the right and fades in; both hosts stay mounted through the transition.
	await expect
		.poll(() => slideX('view-slide-v-main'))
		.toBeGreaterThan(-12);
	await expect
		.poll(() => slideX('view-slide-v-main'))
		.toBeLessThan(0);
	await expect
		.poll(() => slideX('view-slide-v-notes'))
		.toBeGreaterThan(0);
	await expect
		.poll(() => slideX('view-slide-v-notes'))
		.toBeLessThan(12);
	await expect
		.poll(() =>
			page.evaluate(() => {
				const outgoing = document.querySelector('[data-name="view-slide-v-main"]');
				const incoming = document.querySelector('[data-name="view-slide-v-notes"]');
				if (!outgoing || !incoming) return false;
				const o = Number(getComputedStyle(outgoing).opacity);
				const i = Number(getComputedStyle(incoming).opacity);
				return o < 1 && i > 0.05 && i < 1;
			})
		)
		.toBe(true);
	await expect.poll(() => at(page, 'pane-well-p-main').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
	await expect(at(page, 'view-v-main')).toBeVisible();
	await expect(at(page, 'view-v-notes')).toBeVisible();
	await expect(at(page, 'view-v-main')).toBeHidden({ timeout: 2000 });
	await expect(at(page, 'view-v-notes')).toBeVisible();
	await expect.poll(() => slideX('view-slide-v-notes')).toBeCloseTo(0, 1);

	// Rapid switch: each click starts a fresh crossfade in the new direction.
	await at(page, 'tab-v-main').click();
	await expect
		.poll(() => slideX('view-slide-v-notes'))
		.toBeGreaterThan(0);
	await expect
		.poll(() => slideX('view-slide-v-notes'))
		.toBeLessThan(12);
	await at(page, 'tab-v-notes').click();
	await expect
		.poll(() => slideX('view-slide-v-main'))
		.toBeGreaterThan(-12);
	await expect
		.poll(() => slideX('view-slide-v-main'))
		.toBeLessThan(0);
	await expect.poll(() => slideX('view-slide-v-notes')).toBeCloseTo(0, 1);
	await expect(at(page, 'view-v-main')).toBeHidden({ timeout: 2000 });
	await expect(at(page, 'view-v-notes')).toBeVisible();

	// New tab creation: leaving tab nudges out, new host fades in, well stays visible.
	await at(page, 'tab-add-p-main').click();
	await expect(at(page, 'tabs-p-main').locator('[data-name^="tab-v-"]')).toHaveCount(3);
	const addedId = await at(page, 'tabs-p-main')
		.locator('[data-name^="tab-v-"]')
		.last()
		.getAttribute('data-name')
		.then((name) => (name ?? '').slice(4));
	await expect.poll(() => slideX('view-slide-v-notes')).toBeLessThan(0);
	await expect(at(page, `view-${addedId}`)).toBeVisible();
	await expect.poll(() => at(page, 'pane-well-p-main').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
	await expect(at(page, 'view-v-notes')).toBeHidden({ timeout: 2000 });
	await expect.poll(() => slideX(`view-slide-${addedId}`)).toBeCloseTo(0, 1);

	// Switch to v-main, then close it: exit clone spawns for the shared close
	// duration (0.8 * tabGeometryMs), remaining tabs FLIP left, clone cleans up.
	await at(page, 'tab-v-main').click();
	await expect
		.poll(() => slideX(`view-slide-${addedId}`))
		.toBeGreaterThan(0);
	await expect(at(page, `view-${addedId}`)).toBeHidden({ timeout: 2000 });
	const notesXBeforeClose = (await at(page, 'tab-v-notes').boundingBox())?.x ?? 0;
	await at(page, 'tab-close-v-main').click();
	await expect(at(page, 'tab-exit-clone-v-main')).toBeVisible();
	await expect(at(page, 'tab-exit-clone-v-main')).toHaveCount(0, { timeout: 1600 });
	await expect(at(page, 'tab-v-main')).toHaveCount(0);
	await expect.poll(() => tabShiftX('tab-v-notes')).toBeCloseTo(0, 1);
	expect((await at(page, 'tab-v-notes').boundingBox())?.x ?? 0).toBeLessThan(notesXBeforeClose - 0.5);

	// Reduced: tab-local slide still runs but clamps to 80ms; exit clones are skipped.
	await setMotion('reduced');
	await at(page, `tab-${addedId}`).click();
	await expect(at(page, 'view-v-notes')).toBeHidden({ timeout: 900 });
	await expect(at(page, `view-${addedId}`)).toBeVisible();
	await at(page, `tab-close-${addedId}`).click();
	await expect(at(page, `tab-exit-clone-${addedId}`)).toHaveCount(0);
	await expect(at(page, `tab-${addedId}`)).toHaveCount(0);

	// None: instant create and switch have no outgoing layer and no clones.
	await setMotion('none');
	await at(page, 'tab-add-p-main').click();
	await expect(at(page, 'tabs-p-main').locator('[data-name^="tab-v-"]')).toHaveCount(2);
	const instantId = await at(page, 'tabs-p-main')
		.locator('[data-name^="tab-v-"]')
		.last()
		.getAttribute('data-name')
		.then((name) => (name ?? '').slice(4));
	await expect(at(page, `view-${instantId}`)).toBeVisible();
	await expect(at(page, 'view-v-notes')).toBeHidden();
	expect(await slideX(`view-slide-${instantId}`)).toBeCloseTo(0, 1);
	await at(page, 'tab-v-notes').click();
	await expect(at(page, 'view-v-notes')).toBeVisible();
	await expect(at(page, `view-${instantId}`)).toBeHidden();
	expect(await slideX('view-slide-v-notes')).toBeCloseTo(0, 1);

	expect(errors).toEqual([]);
});

test('workspace tabs share the resolved motion clock on the web target', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const slideX = async (name: string) =>
		page.evaluate((target) => {
			const el = document.querySelector(`[data-name="${target}"]`);
			if (!el) return 0;
			const transform = getComputedStyle(el).transform;
			if (!transform || transform === 'none') return 0;
			return new DOMMatrixReadOnly(transform).m41;
		}, name);
	const setTabGeometry = async (ms: number) => {
		await at(page, 'btn-settings').click();
		await expect(at(page, 'settings-dialog')).toBeVisible();
		await at(page, 'settings-nav-motion').click();
		await at(page, 'input-tab-geometry-ms').fill(String(ms));
		await at(page, 'settings-close').click();
		await expect(at(page, 'settings-dialog')).toHaveCount(0);
	};
	const setMotion = async (tier: 'full' | 'reduced' | 'none') => {
		await at(page, 'btn-settings').click();
		await expect(at(page, 'settings-dialog')).toBeVisible();
		await at(page, 'settings-nav-motion').click();
		await at(page, 'btn-motion-tier').click();
		await at(page, `btn-motion-tier-opt-${tier}`).click();
		await at(page, 'settings-close').click();
		await expect(at(page, 'settings-dialog')).toHaveCount(0);
	};

	await setTabGeometry(800);
	await at(page, 'ws-btn-2').click();
	// Workspace switch: incoming slides in, outgoing snapshot slides out, pill glides.
	await expect.poll(() => slideX('workspace-incoming')).toBeGreaterThan(20);
	await expect.poll(() => slideX('workspace-outgoing')).toBeLessThan(-20);
	await expect
		.poll(() =>
			page.evaluate(() => {
				const pill = document.querySelector('[data-name="workspace-active-pill"]');
				const from = document.querySelector('[data-name="ws-btn-1"]');
				const to = document.querySelector('[data-name="ws-btn-2"]');
				if (!pill || !from || !to) return false;
				const strip = document.querySelector('[data-name="workspace-strip"]');
				if (!strip) return false;
				const base = strip.getBoundingClientRect().x;
				const x = pill.getBoundingClientRect().x - base;
				const a = from.getBoundingClientRect().x - base;
				const b = to.getBoundingClientRect().x - base;
				return x > Math.min(a, b) + 0.5 && x < Math.max(a, b) - 0.5;
			})
		)
		.toBe(true);
	await expect.poll(() => slideX('workspace-incoming')).toBeCloseTo(0, 1);
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2000 });
	await expect(at(page, 'tab-d2-scratch')).toBeVisible();

	// Add workspace: enters with scale/fade, switches, settles pill on the new button.
	await at(page, 'ws-add').click();
	await expect(at(page, 'ws-btn-6')).toBeVisible();
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2500 });
	await expect
		.poll(() =>
			page.evaluate(() => {
				const pill = document.querySelector('[data-name="workspace-active-pill"]')?.getBoundingClientRect();
				const btn = document.querySelector('[data-name="ws-btn-6"]')?.getBoundingClientRect();
				return pill && btn ? Math.max(Math.abs(pill.x - btn.x), Math.abs(pill.width - btn.width)) : 999;
			})
		)
		.toBeLessThan(2);

	// Reduced clamps the workspace slide to 80ms; none jumps with no outgoing snapshot.
	await setMotion('reduced');
	await at(page, 'ws-btn-2').click();
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 700 });
	await expect.poll(() => slideX('workspace-incoming')).toBeCloseTo(0, 1);
	await expect(at(page, 'tab-d2-scratch')).toBeVisible();
	await setMotion('none');
	await at(page, 'ws-btn-1').click();
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0);
	await expect.poll(() => slideX('workspace-incoming')).toBeCloseTo(0, 1);
	await expect(at(page, 'tab-v-main')).toBeVisible();

	expect(errors).toEqual([]);
});

test('hiding the tab bar and toolbar from settings reclaims their space on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const boxOf = async (name: string) => (await at(page, name).boundingBox()) ?? { y: 0, height: 0 };
	const wellY = async () => (await boxOf('pane-well-p-main')).y;
	const initialWell = await wellY();
	const tabH = (await boxOf('tabbar-p-main')).height;
	const toolbarH = (await boxOf('pane-toolbar-p-main')).height;
	const gap = 6;
	expect(tabH).toBe(24);
	expect(toolbarH).toBe(28);

	await at(page, 'btn-settings').click();
	await expect(at(page, 'settings-dialog')).toBeVisible();
	await at(page, 'settings-nav-tabs').click();
	const hideTabBar = at(page, 'btn-hide-tabbar');
	const hideToolbar = at(page, 'btn-hide-toolbar');
	await expect(hideTabBar).toHaveAttribute('aria-checked', 'false');
	await expect(hideToolbar).toHaveAttribute('aria-checked', 'false');

	// Hide toolbar only: its height is reclaimed, tab strip stays.
	await hideToolbar.click();
	await expect(hideToolbar).toHaveAttribute('aria-checked', 'true');
	await at(page, 'settings-close').click();
	await expect(at(page, 'settings-dialog')).toHaveCount(0);
	await expect(at(page, 'pane-toolbar-p-main')).toHaveCount(0);
	await expect(at(page, 'tabbar-p-main')).toBeVisible();
	await expect.poll(wellY).toBeCloseTo(initialWell - toolbarH - gap, 1);

	// Hide the tab bar too: the tab strip disappears and its height is reclaimed.
	await at(page, 'btn-settings').click();
	await expect(at(page, 'settings-dialog')).toBeVisible();
	await at(page, 'settings-nav-tabs').click();
	await at(page, 'btn-hide-tabbar').click();
	await expect(at(page, 'btn-hide-tabbar')).toHaveAttribute('aria-checked', 'true');
	await at(page, 'settings-close').click();
	await expect(at(page, 'tabbar-p-main')).toHaveCount(0);
	await expect(at(page, 'tab-v-main')).toHaveCount(0);
	await expect.poll(wellY).toBeCloseTo(initialWell - toolbarH - gap - tabH - gap, 1);

	// Both settings persist across reload and can be switched back off.
	const stored = await page.evaluate(() => localStorage.getItem('horizon-settings-extra:v1'));
	expect(stored).toContain('"hideTabBar":true');
	expect(stored).toContain('"hideToolbar":true');
	await page.reload();
	await expect(at(page, 'pane-p-main')).toBeVisible();
	await expect(at(page, 'tabbar-p-main')).toHaveCount(0);
	await expect(at(page, 'pane-toolbar-p-main')).toHaveCount(0);
	await expect.poll(wellY).toBeCloseTo(initialWell - toolbarH - gap - tabH - gap, 1);

	await at(page, 'btn-settings').click();
	await expect(at(page, 'settings-dialog')).toBeVisible();
	await at(page, 'settings-nav-tabs').click();
	await at(page, 'btn-hide-tabbar').click();
	await at(page, 'btn-hide-toolbar').click();
	await at(page, 'settings-close').click();
	await expect(at(page, 'tabbar-p-main')).toBeVisible();
	await expect(at(page, 'pane-toolbar-p-main')).toBeVisible();
	await expect.poll(wellY).toBeCloseTo(initialWell, 1);

	expect(errors).toEqual([]);
});

test('pane toolbars animate presence when hiding and showing from settings on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const startSampling = () =>
		page.evaluate(() => {
			const w = window as unknown as { __tbHeights?: number[]; __tbSampling?: boolean };
			w.__tbHeights = [];
			w.__tbSampling = true;
			const sample = () => {
				const el = document.querySelector('[data-name="pane-toolbar-p-main"]');
				if (el) w.__tbHeights!.push(parseFloat(getComputedStyle(el).height));
				if (w.__tbSampling) requestAnimationFrame(sample);
			};
			requestAnimationFrame(sample);
		});
	const stopSampling = () =>
		page.evaluate(() => {
			const w = window as unknown as { __tbHeights?: number[]; __tbSampling?: boolean };
			w.__tbSampling = false;
			return w.__tbHeights ?? [];
		});

	await at(page, 'btn-settings').click();
	await at(page, 'settings-nav-tabs').click();
	await startSampling();
	await at(page, 'btn-hide-toolbar').click();
	await at(page, 'settings-close').click();
	await expect(at(page, 'pane-toolbar-p-main')).toHaveCount(0);
	const closing = await stopSampling();
	expect(closing.some((h) => h > 0.5 && h < 27.5)).toBe(true);

	await at(page, 'btn-settings').click();
	await at(page, 'settings-nav-tabs').click();
	await startSampling();
	await at(page, 'btn-hide-toolbar').click();
	await at(page, 'settings-close').click();
	await expect(at(page, 'pane-toolbar-p-main')).toBeVisible();
	await expect.poll(async () => (await at(page, 'pane-toolbar-p-main').boundingBox())?.height ?? 0).toBe(28);
	const opening = await stopSampling();
	expect(opening.some((h) => h > 0.5 && h < 27.5)).toBe(true);

	expect(errors).toEqual([]);
});

test('pane-level app sidebars toggle from the toolbar and sit beside content with a gap on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const boxOf = async (name: string) => (await at(page, name).boundingBox()) ?? null;
	const gap = 6;
	const base = await boxOf('pane-well-p-main');
	expect(base).not.toBeNull();
	if (!base) return;
	await expect(at(page, 'pane-sidebar-left-p-main')).toHaveCount(0);

	const startSampling = (name: string) =>
		page.evaluate((name) => {
			const w = window as unknown as {
				__sbSamples?: Array<{ width: number; opacity: number }>;
				__sbSampling?: boolean;
				__sbName?: string;
			};
			w.__sbSamples = [];
			w.__sbSampling = true;
			w.__sbName = name;
			const sample = () => {
				const el = document.querySelector(`[data-name="${w.__sbName}"]`);
				if (el) {
					const cs = getComputedStyle(el);
					w.__sbSamples!.push({ width: parseFloat(cs.width), opacity: parseFloat(cs.opacity) });
				}
				if (w.__sbSampling) requestAnimationFrame(sample);
			};
			requestAnimationFrame(sample);
		}, name);
	const stopSampling = () =>
		page.evaluate(() => {
			const w = window as unknown as {
				__sbSamples?: Array<{ width: number; opacity: number }>;
				__sbSampling?: boolean;
			};
			w.__sbSampling = false;
			return w.__sbSamples ?? [];
		});

	await startSampling('pane-sidebar-left-p-main');
	await at(page, 'pane-toolbar-p-main-sidebar-toggle-left').click();
	await expect(at(page, 'pane-sidebar-left-p-main')).toBeVisible();
	await expect(at(page, 'pane-sidebar-left-p-main-label')).toHaveText('Explorer');
	await expect(at(page, 'pane-sidebar-left-p-main-item-files')).toBeVisible();
	await expect
		.poll(async () => {
			const box = await boxOf('pane-sidebar-left-p-main');
			return box ? Math.abs(box.width - 176) : 999;
		})
		.toBeLessThan(1);
	const leftOpening = await stopSampling();
	expect(leftOpening.some((s) => s.width > 0.5 && s.width < 175.5)).toBe(true);
	expect(leftOpening.some((s) => s.opacity > 0.01 && s.opacity < 0.99)).toBe(true);
	const left = await boxOf('pane-sidebar-left-p-main');
	const wellLeft = await boxOf('pane-well-p-main');
	expect(left).not.toBeNull();
	expect(wellLeft).not.toBeNull();
	if (!left || !wellLeft) return;
	expect(left.y).toBeCloseTo(wellLeft.y, 0);
	expect(left.height).toBeCloseTo(wellLeft.height, 0);
	expect(wellLeft.x - (left.x + left.width)).toBeCloseTo(gap, 0);
	expect(wellLeft.width).toBeLessThan(base.width - 100);

	await startSampling('pane-sidebar-right-p-main');
	await at(page, 'pane-toolbar-p-main-sidebar-toggle-right').click();
	await expect(at(page, 'pane-sidebar-right-p-main')).toBeVisible();
	await expect(at(page, 'pane-sidebar-right-p-main-label')).toHaveText('Outline');
	await expect
		.poll(async () => {
			const box = await boxOf('pane-sidebar-right-p-main');
			return box ? Math.abs(box.width - 164) : 999;
		})
		.toBeLessThan(1);
	const rightOpening = await stopSampling();
	expect(rightOpening.some((s) => s.width > 0.5 && s.width < 163.5)).toBe(true);
	const right = await boxOf('pane-sidebar-right-p-main');
	const wellRight = await boxOf('pane-well-p-main');
	expect(right).not.toBeNull();
	expect(wellRight).not.toBeNull();
	if (!right || !wellRight) return;
	expect(right.y).toBeCloseTo(wellRight.y, 0);
	expect(wellRight.x + wellRight.width + gap).toBeCloseTo(right.x, 0);
	expect(wellRight.width).toBeLessThan(wellLeft.width - 100);

	await startSampling('pane-sidebar-left-p-main');
	await at(page, 'pane-toolbar-p-main-sidebar-toggle-left').click();
	await expect(at(page, 'pane-sidebar-left-p-main')).toHaveCount(0);
	const leftClosing = await stopSampling();
	expect(leftClosing.some((s) => s.width > 0.5 && s.width < 175.5)).toBe(true);
	expect(leftClosing.some((s) => s.opacity > 0.01 && s.opacity < 0.99)).toBe(true);
	await expect(at(page, 'pane-sidebar-right-p-main')).toBeVisible();
	await startSampling('pane-sidebar-right-p-main');
	await at(page, 'pane-toolbar-p-main-sidebar-toggle-right').click();
	await expect(at(page, 'pane-sidebar-right-p-main')).toHaveCount(0);
	const rightClosing = await stopSampling();
	expect(rightClosing.some((s) => s.width > 0.5 && s.width < 163.5)).toBe(true);
	await expect
		.poll(async () => {
			const box = await boxOf('pane-well-p-main');
			return box ? Math.max(Math.abs(box.x - base.x), Math.abs(box.width - base.width)) : 999;
		})
		.toBeLessThan(1);

	expect(errors).toEqual([]);
});

test('workspace plus and top-right debug stats work on the web target', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	// FPS sampler fills the top-right debug readout after its 500ms window.
	await expect(at(page, 'fps-stats')).toBeVisible();
	await expect
		.poll(async () => parseInt((await at(page, 'fps-value').textContent()) ?? '0', 10))
		.toBeGreaterThan(0);
	await expect(at(page, 'fps-value')).toHaveText(/^\d+ fps$/);
	await expect(at(page, 'frame-ms')).toHaveText(/^\d+\.\d ms$/);

	// Plus button appends and activates workspace 6 with its generated layout.
	await expect(at(page, 'ws-btn-6')).toHaveCount(0);
	await at(page, 'ws-add').click();
	await expect(at(page, 'ws-btn-6')).toBeVisible();
	await expect(at(page, 'ws-btn-6')).toHaveAttribute('aria-label', 'Workspace 6');
	await expect(at(page, 'tab-label-w6-editor')).toBeVisible();
	await expect(at(page, 'pane-count')).toHaveText('2 panes');
	await expect(at(page, 'tab-count')).toHaveText('2 tabs');
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2000 });
	await expect
		.poll(() =>
			page.evaluate(() => {
				const pill = document.querySelector('[data-name="workspace-active-pill"]')?.getBoundingClientRect();
				const btn = document.querySelector('[data-name="ws-btn-6"]')?.getBoundingClientRect();
				return pill && btn ? Math.max(Math.abs(pill.x - btn.x), Math.abs(pill.width - btn.width)) : 999;
			})
		)
		.toBeLessThan(2);

	expect(errors).toEqual([]);
});

test('sidebars resize by dragging and persist widths across reload on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	// Open the left navigator and drag its inner handle wider.
	await at(page, 'btn-sidebar-left').click();
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await expect.poll(() => widthOf(page, 'sidebar-left')).toBeGreaterThan(200);
	await page.waitForTimeout(320);
	const leftSlotBox = await at(page, 'sidebar-left-slot').boundingBox();
	const leftBox = await at(page, 'sidebar-left').boundingBox();
	expect(leftSlotBox).not.toBeNull();
	expect(leftBox).not.toBeNull();
	expect(leftSlotBox!.x + leftSlotBox!.width - (leftBox!.x + leftBox!.width)).toBeCloseTo(6, 0);
	const leftStart = await widthOf(page, 'sidebar-left');
	const leftHandle = await at(page, 'sidebar-resize-left').boundingBox();
	expect(leftHandle).not.toBeNull();
	if (!leftHandle) return;
	const lx = leftHandle.x + leftHandle.width / 2;
	const ly = leftHandle.y + leftHandle.height / 2;
	await page.mouse.move(lx, ly);
	await page.mouse.down();
	await page.mouse.move(lx + 90, ly, { steps: 5 });
	await page.mouse.up();
	await expect.poll(() => widthOf(page, 'sidebar-left')).toBeGreaterThan(leftStart + 80);
	const leftW = Math.round(await widthOf(page, 'sidebar-left'));
	expect(await widthOf(page, 'sidebar-left-slot')).toBeCloseTo(await widthOf(page, 'sidebar-left') + 6, 0);

	// Open the right inspector and drag its inner handle inward (left).
	await at(page, 'btn-sidebar-right').click();
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await expect.poll(() => widthOf(page, 'sidebar-right')).toBeGreaterThan(200);
	await page.waitForTimeout(320);
	const rightSlotBox = await at(page, 'sidebar-right-slot').boundingBox();
	const rightBox = await at(page, 'sidebar-right').boundingBox();
	expect(rightSlotBox).not.toBeNull();
	expect(rightBox).not.toBeNull();
	expect(rightBox!.x - rightSlotBox!.x).toBeCloseTo(6, 0);
	expect(rightSlotBox!.x + rightSlotBox!.width - (rightBox!.x + rightBox!.width)).toBeCloseTo(0, 0);
	const rightStart = await widthOf(page, 'sidebar-right');
	const rightHandle = await at(page, 'sidebar-resize-right').boundingBox();
	expect(rightHandle).not.toBeNull();
	if (!rightHandle) return;
	const rx = rightHandle.x + rightHandle.width / 2;
	const ry = rightHandle.y + rightHandle.height / 2;
	await page.mouse.move(rx, ry);
	await page.mouse.down();
	await page.mouse.move(rx - 80, ry, { steps: 5 });
	await page.mouse.up();
	await expect.poll(() => widthOf(page, 'sidebar-right')).toBeGreaterThan(rightStart + 70);
	expect(await widthOf(page, 'sidebar-right-slot')).toBeCloseTo(await widthOf(page, 'sidebar-right') + 6, 0);

	// Widths survived into settings-extra storage, and reload restores them when reopened.
	const stored = await page.evaluate(() => localStorage.getItem('horizon-settings-extra:v1'));
	const parsed = JSON.parse(stored ?? '{}');
	expect(parsed.leftSidebarWidth).toBeGreaterThan(leftStart + 80);
	expect(parsed.rightSidebarWidth).toBeGreaterThan(rightStart + 70);
	expect(Math.abs(parsed.leftSidebarWidth - leftW)).toBeLessThanOrEqual(1);

	await page.reload();
	await expect(at(page, 'pane-p-main')).toBeVisible();
	await expect(at(page, 'sidebar-left')).toHaveCount(0);
	await at(page, 'btn-sidebar-left').click();
	await expect
		.poll(async () => Math.round(await widthOf(page, 'sidebar-left')))
		.toBe(parsed.leftSidebarWidth);
	await at(page, 'btn-sidebar-right').click();
	await expect
		.poll(async () => Math.round(await widthOf(page, 'sidebar-right')))
		.toBe(parsed.rightSidebarWidth);

	expect(errors).toEqual([]);
});

test('tablet sidebars open as visible overlay drawers on the web target', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await page.setViewportSize({ width: 800, height: 700 });
	await expect.poll(() => widthOf(page, 'workspace-area')).toBeGreaterThan(700);
	const wsBefore = await widthOf(page, 'workspace-area');

	await at(page, 'btn-sidebar-left').click();
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await expect.poll(() => widthOf(page, 'sidebar-left')).toBeGreaterThan(200);
	await expect
		.poll(async () => {
			const box = await at(page, 'sidebar-left').boundingBox();
			return box ? box.x + box.width <= 800 && box.width > 200 : false;
		})
		.toBe(true);
	expect(await widthOf(page, 'workspace-area')).toBeCloseTo(wsBefore, 0);
	await page.keyboard.press('Escape');
	await expect(at(page, 'sidebar-left')).toHaveCount(0);

	await at(page, 'btn-sidebar-right').click();
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await expect.poll(() => widthOf(page, 'sidebar-right')).toBeGreaterThan(200);
	await expect
		.poll(async () => {
			const box = await at(page, 'sidebar-right').boundingBox();
			return box ? box.x >= 0 && box.x + box.width <= 800 && box.width > 200 : false;
		})
		.toBe(true);
	expect(await widthOf(page, 'workspace-area')).toBeCloseTo(wsBefore, 0);
	await page.keyboard.press('Escape');
	await expect(at(page, 'sidebar-right')).toHaveCount(0);

	expect(errors).toEqual([]);
});

test('new keyboard shortcuts work across the workspace and pinned dialog on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const wellColor = (name: string) =>
		at(page, name).evaluate((el) => getComputedStyle(el).backgroundColor);
	const focusedWell = await wellColor('pane-well-p-main');
	const unfocusedWell = await wellColor('pane-well-p-top');
	expect(focusedWell).not.toBe(unfocusedWell);

	// Super+arrows activate panes by direction.
	await page.keyboard.press('Meta+ArrowRight');
	await expect.poll(() => wellColor('pane-well-p-main')).toBe(unfocusedWell);
	expect([await wellColor('pane-well-p-top'), await wellColor('pane-well-p-bot')]).toContain(focusedWell);
	await page.keyboard.press('Meta+ArrowLeft');
	await expect.poll(() => wellColor('pane-well-p-main')).toBe(focusedWell);

	// Super+[ / Super+] toggle the navigator and inspector.
	await expect(at(page, 'sidebar-left')).toHaveCount(0);
	await page.keyboard.press('Meta+BracketLeft');
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await page.keyboard.press('Meta+BracketLeft');
	await expect(at(page, 'sidebar-left')).toHaveCount(0);
	await page.keyboard.press('Meta+BracketRight');
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await page.keyboard.press('Meta+BracketRight');
	await expect(at(page, 'sidebar-right')).toHaveCount(0);

	// Super+Alt+arrows switch workspaces.
	await page.keyboard.press('Meta+Alt+ArrowRight');
	await expect(at(page, 'tab-d2-scratch')).toBeVisible();
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2000 });
	await page.keyboard.press('Meta+Alt+ArrowLeft');
	await expect(at(page, 'tab-v-main')).toBeVisible();
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2000 });

	// Alt+X closes the focused tab.
	await at(page, 'tab-v-main').click();
	await expect(at(page, 'tab-count')).toHaveText('4 tabs');
	await page.keyboard.press('Alt+x');
	await expect(at(page, 'tab-v-main')).toHaveCount(0, { timeout: 2000 });
	await expect(at(page, 'tab-count')).toHaveText('3 tabs');

	// Super+P pins the active workspace tab and opens the pinned dialog.
	await page.keyboard.press('Meta+p');
	await expect(at(page, 'pin-chassis')).toBeVisible();
	await expect(at(page, 'tab-v-notes')).toBeVisible();
	await expect(at(page, 'tab-count')).toHaveText('2 tabs');

	// Alt+X inside the pinned dialog closes its focused tab, not the workspace's.
	await page.keyboard.press('Alt+x');
	await expect(at(page, 'tab-v-notes')).toHaveCount(0, { timeout: 2000 });
	await expect(at(page, 'pin-chassis')).toBeVisible();
	await expect(at(page, 'tab-count')).toHaveText('2 tabs');

	// Super+P inside the pinned dialog unpins its active tab back to the workspace.
	await at(page, 'tab-v-pin-note').click();
	await page.keyboard.press('Meta+p');
	await expect(at(page, 'pin-chassis')).toHaveCount(0, { timeout: 2500 });
	await expect(at(page, 'tab-v-pin-note')).toBeVisible();
	await expect(at(page, 'tab-count')).toHaveText('3 tabs');

	// Reopen the pinned dialog, split it, and verify Super+Arrow moves its pane focus.
	await page.keyboard.press('Meta+/');
	await expect(at(page, 'pin-chassis')).toBeVisible();
	await at(page, 'pane-menu-p-pin').click();
	await expect(at(page, 'pane-menu-split-down')).toBeVisible();
	await at(page, 'pane-menu-split-down').click();
	await expect.poll(() => at(page, 'pin-chassis').locator('[data-name^="pane-well-"]').count()).toBe(2);
	const pinWells = at(page, 'pin-chassis').locator('[data-name^="pane-well-"]');
	const boxes = await pinWells.evaluateAll((els) =>
		els.map((el) => ({
			name: el.getAttribute('data-name') ?? '',
			y: el.getBoundingClientRect().y,
			color: getComputedStyle(el).backgroundColor
		}))
	);
	boxes.sort((a, b) => a.y - b.y);
	expect(boxes[0].color).not.toBe(boxes[1].color);
	const topWell = at(page, boxes[0].name);
	const bottomWell = at(page, boxes[1].name);
	if (boxes[0].color === focusedWell) {
		await page.keyboard.press('Meta+ArrowDown');
		await expect.poll(() => bottomWell.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(focusedWell);
		await expect.poll(() => topWell.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(unfocusedWell);
	} else {
		await page.keyboard.press('Meta+ArrowUp');
		await expect.poll(() => topWell.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(focusedWell);
		await expect.poll(() => bottomWell.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(unfocusedWell);
	}

	expect(errors).toEqual([]);
});

test('focus band — outer tab bar hover keeps Super+. on workspace tabs on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));

	await at(page, 'pane-menu-p-main').click();
	await at(page, 'pane-menu-new-group').click();
	await expect.poll(() => countPrefix(page, 'group-pane-gp-')).toBe(1);

	await page.locator('[data-name^="group-tabbar-"]').first().hover();
	await at(page, 'tabbar-p-main').hover();
	await at(page, 'tab-v-main').click();
	await page.keyboard.press('Meta+Period');
	await expect(at(page, 'tab-v-notes')).toBeVisible({ timeout: 2000 });

	expect(errors).toEqual([]);
});

test('tab cycle — Super+. walks panes and wraps to the next workspace on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));

	await at(page, 'tab-v-notes').click();
	await page.keyboard.press('Meta+Period');
	await expect(at(page, 'view-v-top')).toBeVisible({ timeout: 2000 });
	await at(page, 'tab-v-bot').click();
	await page.keyboard.press('Meta+Period');
	await expect(at(page, 'tab-d2-scratch')).toBeVisible({ timeout: 2500 });
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2500 });
	await page.keyboard.press('Meta+Comma');
	await expect(at(page, 'tab-v-bot')).toBeVisible({ timeout: 2500 });

	expect(errors).toEqual([]);
});

test('reopen tab — Alt+Shift+X restores the last closed workspace tab on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));

	await at(page, 'tab-v-main').click();
	await expect(at(page, 'tab-count')).toHaveText('4 tabs');
	await page.keyboard.press('Alt+x');
	await expect(at(page, 'tab-v-main')).toHaveCount(0, { timeout: 2000 });
	await expect(at(page, 'tab-count')).toHaveText('3 tabs');
	// Alt+Shift+X — same closed-tab stack; avoids Chromium stealing Meta+Shift+T.
	await page.keyboard.press('Alt+Shift+x');
	await expect(at(page, 'tab-v-main')).toBeVisible({ timeout: 2000 });
	await expect(at(page, 'tab-count')).toHaveText('4 tabs');

	expect(errors).toEqual([]);
});

test('command palette — Super+Space opens the shell command overlay on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));

	await expect(at(page, 'command-palette')).toHaveCount(0);
	await page.keyboard.press('Meta+Space');
	await expect(at(page, 'command-palette')).toBeVisible();
	await expect(at(page, 'command-palette-input')).toBeVisible();
	await expect(at(page, 'command-palette-item-sidebar-both')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(at(page, 'command-palette')).toHaveCount(0);

	expect(errors).toEqual([]);
});

test('Super+G groups and Super+Shift+G ungroups a pane', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await expect(at(page, 'tabbar-p-top')).toBeVisible();
	await at(page, 'tab-v-top').click();
	await page.keyboard.press('Meta+g');
	await expect(at(page, 'tabbar-p-top')).toBeVisible();
	await page.keyboard.press('Meta+Shift+g');
	await expect(at(page, 'tabbar-p-top')).toHaveCount(0);
	await expect(at(page, 'pane-well-p-top')).toBeVisible();
	await page.keyboard.press('Meta+g');
	await expect(at(page, 'tabbar-p-top')).toBeVisible();

	await at(page, 'tab-v-main').click();
	await page.keyboard.press('Meta+Shift+g');
	await expect(at(page, 'pane-count')).toHaveText('4 panes');
	await expect(at(page, 'tabbar-p-main')).toBeVisible();

	expect(errors).toEqual([]);
});

test('Option chords trigger from the physical key when macOS changes event.key on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await at(page, 'tab-v-main').click();
	await expect(at(page, 'tab-count')).toHaveText('4 tabs');
	await page.evaluate(() => {
		window.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: '≈',
				code: 'KeyX',
				altKey: true,
				bubbles: true,
				cancelable: true
			})
		);
	});
	await expect(at(page, 'tab-v-main')).toHaveCount(0);
	await expect(at(page, 'tab-count')).toHaveText('3 tabs');

	expect(errors).toEqual([]);
});

test('multi-tab pane close asks for confirmation on the web target', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	// Single-tab pane closes immediately without a dialog.
	await at(page, 'pane-close-p-top').click();
	await expect(at(page, 'pane-p-top')).toHaveCount(0);
	await expect(at(page, 'confirm-close-dialog')).toHaveCount(0);

	// Multi-tab header close asks first; Cancel keeps the pane and all tabs.
	await at(page, 'pane-close-p-main').click();
	await expect(at(page, 'confirm-close-dialog')).toBeVisible();
	await expect(at(page, 'confirm-close-title')).toContainText('Close 2 tabs in this pane?');
	await at(page, 'confirm-close-cancel').click();
	await expect(at(page, 'confirm-close-dialog')).toHaveCount(0);
	await expect(at(page, 'pane-p-main')).toBeVisible();
	await expect(at(page, 'tab-v-main')).toBeVisible();
	await expect(at(page, 'tab-v-notes')).toBeVisible();

	// Escape cancels too.
	await at(page, 'pane-close-p-main').click();
	await expect(at(page, 'confirm-close-dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(at(page, 'confirm-close-dialog')).toHaveCount(0);
	await expect(at(page, 'pane-p-main')).toBeVisible();

	// The tab-bar context menu routes through the same confirmation.
	await at(page, 'tabbar-p-main').click({ button: 'right' });
	await expect(at(page, 'context-item-ctx-close-pane')).toBeVisible();
	await at(page, 'context-item-ctx-close-pane').click();
	await expect(at(page, 'confirm-close-dialog')).toBeVisible();
	await at(page, 'confirm-close-action').click();
	await expect(at(page, 'confirm-close-dialog')).toHaveCount(0);
	await expect(at(page, 'pane-p-main')).toHaveCount(0);

	// The pinned dialog routes through the same confirmation, and Escape cancels
	// only the dialog without closing the modal pin overlay behind it.
	await page.keyboard.press('Meta+/');
	await expect(at(page, 'pin-chassis')).toBeVisible();
	await at(page, 'tabbar-p-pin').click({ button: 'right' });
	await expect(at(page, 'context-item-ctx-pin-new-tab')).toBeVisible();
	await at(page, 'context-item-ctx-pin-new-tab').click();
	await expect(at(page, 'tab-v-pin-note')).toBeVisible();
	await expect.poll(() => at(page, 'pin-chassis').locator('[role="tab"]').count()).toBe(2);
	await at(page, 'tabbar-p-pin').click({ button: 'right' });
	await expect(at(page, 'context-item-ctx-pin-close-pane')).toBeVisible();
	await at(page, 'context-item-ctx-pin-close-pane').click();
	await expect(at(page, 'confirm-close-dialog')).toBeVisible();
	await expect(at(page, 'confirm-close-title')).toContainText('Close 2 tabs in this pane?');
	await page.keyboard.press('Escape');
	await expect(at(page, 'confirm-close-dialog')).toHaveCount(0);
	await expect(at(page, 'pin-chassis')).toBeVisible();
	await at(page, 'tabbar-p-pin').click({ button: 'right' });
	await expect(at(page, 'context-item-ctx-pin-close-pane')).toBeVisible();
	await at(page, 'context-item-ctx-pin-close-pane').click();
	await expect(at(page, 'confirm-close-dialog')).toBeVisible();
	await at(page, 'confirm-close-action').click();
	await expect(at(page, 'confirm-close-dialog')).toHaveCount(0);
	await expect(at(page, 'pin-chassis')).toHaveCount(0, { timeout: 2500 });

	expect(errors).toEqual([]);
});

test('glass dialog plates keep an unclipped blur and tint and stay centered on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const plateOf = (blurName: string) =>
		at(page, blurName).evaluate((img) => {
			const tint = img.parentElement?.nextElementSibling;
			const ib = img.getBoundingClientRect();
			const tb = tint?.getBoundingClientRect();
			const bg = tint ? getComputedStyle(tint).backgroundColor : '';
			const alphaMatch = /\/\s*([0-9.]+)\)/.exec(bg) ?? /rgba\([^)]*,\s*([0-9.]+)\)/.exec(bg);
			return {
				img: { x: ib.x, y: ib.y, width: ib.width, height: ib.height },
				tint: { width: tb?.width ?? 0, height: tb?.height ?? 0 },
				tintAlpha: alphaMatch ? Number(alphaMatch[1]) : bg.startsWith('rgb(') ? 1 : 0
			};
		});

	const expectPlate = async (blurName: string, box: { width: number; height: number }) => {
		await expect
			.poll(async () => (await plateOf(blurName)).tintAlpha, { timeout: 4_000 })
			.toBeGreaterThan(0.5);
		const plate = await plateOf(blurName);
		// The blurred wallpaper is a root-aligned copy, not shrunk to the dialog.
		expect(plate.img.x).toBeLessThanOrEqual(2);
		expect(plate.img.y).toBeLessThanOrEqual(2);
		expect(Math.round(plate.img.width)).toBe(1440);
		expect(Math.round(plate.img.height)).toBe(900);
		expect(plate.tint.width).toBeGreaterThanOrEqual(box.width - 2);
		expect(plate.tint.height).toBeGreaterThanOrEqual(box.height - 2);
	};

	await at(page, 'btn-settings').click();
	await expect(at(page, 'settings-dialog')).toBeVisible();
	const settingsBox = (await at(page, 'settings-dialog').boundingBox())!;
	expect(Math.round(settingsBox.width)).toBe(960);
	expect(Math.round(settingsBox.height)).toBe(680);
	expect(Math.round(settingsBox.x)).toBe(240);
	expect(Math.round(settingsBox.y)).toBe(110);
	await expect(at(page, 'settings-blur')).toHaveCount(0);
	const settingsAlpha = await at(page, 'settings-dialog').evaluate((el) => {
		const bg = getComputedStyle(el).backgroundColor;
		const match = /rgba?\([^)]*(?:,\s*([0-9.]+))?\)/.exec(bg);
		return match?.[1] === undefined ? 1 : Number(match[1]);
	});
	expect(settingsAlpha).toBeGreaterThan(0.99);
	await at(page, 'settings-close').click();
	await expect(at(page, 'settings-dialog')).toHaveCount(0);

	await at(page, 'pane-close-p-main').click();
	await expect(at(page, 'confirm-close-dialog')).toBeVisible();
	const confirmBox = (await at(page, 'confirm-close-dialog').boundingBox())!;
	expect(Math.round(confirmBox.width)).toBe(368);
	expect(Math.round(confirmBox.height)).toBe(176);
	expect(Math.round(confirmBox.x)).toBe(536);
	expect(Math.round(confirmBox.y)).toBe(362);
	await expectPlate('confirm-close-blur', confirmBox);
	for (const name of ['confirm-close-title', 'confirm-close-description', 'confirm-close-cancel', 'confirm-close-action']) {
		const box = (await at(page, name).boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(confirmBox.x);
		expect(box.y).toBeGreaterThanOrEqual(confirmBox.y);
		expect(box.x + box.width).toBeLessThanOrEqual(confirmBox.x + confirmBox.width + 1);
		expect(box.y + box.height).toBeLessThanOrEqual(confirmBox.y + confirmBox.height + 1);
	}
	await at(page, 'confirm-close-cancel').click();

	expect(errors).toEqual([]);
});

test('pane tab bars animate presence when hiding and showing from settings on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const startSampling = (name: string) =>
		page.evaluate((name) => {
			const w = window as unknown as { __heights?: number[]; __sampling?: boolean };
			w.__heights = [];
			w.__sampling = true;
			const sample = () => {
				const el = document.querySelector(`[data-name="${name}"]`);
				if (el) w.__heights!.push(parseFloat(getComputedStyle(el).height));
				if (w.__sampling) requestAnimationFrame(sample);
			};
			requestAnimationFrame(sample);
		}, name);
	const stopSampling = () =>
		page.evaluate(() => {
			const w = window as unknown as { __heights?: number[]; __sampling?: boolean };
			w.__sampling = false;
			return w.__heights ?? [];
		});

	await at(page, 'btn-settings').click();
	await at(page, 'settings-nav-tabs').click();
	await startSampling('tabbar-p-main');
	await at(page, 'btn-hide-tabbar').click();
	await at(page, 'settings-close').click();
	await expect(at(page, 'tabbar-p-main')).toHaveCount(0);
	const closing = await stopSampling();
	expect(closing.some((h) => h > 0.5 && h < 23.5)).toBe(true);

	await at(page, 'btn-settings').click();
	await at(page, 'settings-nav-tabs').click();
	await startSampling('tabbar-p-main');
	await at(page, 'btn-hide-tabbar').click();
	await at(page, 'settings-close').click();
	await expect(at(page, 'tabbar-p-main')).toBeVisible();
	await expect.poll(async () => (await at(page, 'tabbar-p-main').boundingBox())?.height ?? 0).toBe(24);
	const opening = await stopSampling();
	expect(opening.some((h) => h > 0.5 && h < 23.5)).toBe(true);

	expect(errors).toEqual([]);
});


test('hover dwell shows insert affordances for pane gutters and tab gaps on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const paneWellCount = () => countPrefix(page, 'pane-well-');
	expect(await paneWellCount()).toBe(3);

	// Pane gutter: movement beyond the dwell slop restarts the 3s timer.
	// Use a point away from the junction handle where the split meets the right column.
	const gutter = await at(page, 'resizer-rz:r:0').boundingBox();
	expect(gutter).not.toBeNull();
	if (!gutter) return;
	const gx = gutter.x + gutter.width / 2;
	const gy = gutter.y + gutter.height * 0.72;
	await page.mouse.move(gx, gy);
	await page.waitForTimeout(700);
	await expect(at(page, 'pane-gap-add-rz:r:0')).toHaveCount(0);
	await page.mouse.move(gx, gy + 30);
	await page.waitForTimeout(1200);
	await expect(at(page, 'pane-gap-add-rz:r:0')).toHaveCount(0);
	await expect(at(page, 'pane-gap-add-rz:r:0')).toBeVisible({ timeout: 2600 });

	// Leaving the gutter cancels the affordance, and returning re-arms it.
	await page.mouse.move(gx - 80, gy + 30);
	await expect(at(page, 'pane-gap-add-rz:r:0')).toHaveCount(0);
	await page.mouse.move(gx, gy + 30);
	await expect(at(page, 'pane-gap-add-rz:r:0')).toBeVisible({ timeout: 3600 });

	// Losing window focus cancels it; a fresh pointer move re-arms the dwell.
	await page.evaluate(() => window.dispatchEvent(new Event('blur')));
	await expect(at(page, 'pane-gap-add-rz:r:0')).toHaveCount(0);
	await page.mouse.move(gx + 1, gy + 30);
	await expect(at(page, 'pane-gap-add-rz:r:0')).toBeVisible({ timeout: 3600 });

	// Escape cancels it, and the click still works once the plus is armed again.
	await page.keyboard.press('Escape');
	await expect(at(page, 'pane-gap-add-rz:r:0')).toHaveCount(0);
	await page.mouse.move(gx - 1, gy + 30);
	await expect(at(page, 'pane-gap-add-rz:r:0')).toBeVisible({ timeout: 3600 });

	await at(page, 'pane-gap-add-rz:r:0').click();
	await expect.poll(paneWellCount).toBe(4);

	// Tab gap: the inserted tab lands between the two existing tabs and activates.
	const mainTab = await at(page, 'tab-v-main').boundingBox();
	const notesTab = await at(page, 'tab-v-notes').boundingBox();
	expect(mainTab && notesTab).toBeTruthy();
	if (!mainTab || !notesTab) return;
	const tx = (mainTab.x + mainTab.width + notesTab.x) / 2;
	const ty = mainTab.y + mainTab.height / 2;
	await page.mouse.move(tx, ty);
	await page.waitForTimeout(700);
	await expect(at(page, 'tab-gap-add-p-main-1')).toHaveCount(0);
	await expect(at(page, 'tab-gap-add-p-main-1')).toBeVisible({ timeout: 3000 });
	await at(page, 'tab-gap-add-p-main-1').click();

	const tabs = at(page, 'tabs-p-main').locator('[role="tab"]');
	await expect(tabs).toHaveCount(3);
	const order = await tabs.evaluateAll((els) => els.map((el) => el.getAttribute('data-name') ?? ''));
	expect(order[0]).toBe('tab-v-main');
	expect(order[2]).toBe('tab-v-notes');
	expect(order[1]).toMatch(/^tab-v-\d+$/);
	await expect(at(page, `tab-${order[1].slice(4)}`)).toHaveAttribute('aria-selected', 'true');
	await expect(at(page, 'tab-v-main')).toHaveAttribute('aria-selected', 'false');

	expect(errors).toEqual([]);
});

test('shell rail frames the workbench, persists the agent sidebar, and creates custom lenses on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await expect(at(page, 'workbench-shell')).toBeVisible();
	await expect(at(page, 'shell-rail')).toBeVisible();
	for (const id of ['agent', 'workbench', 'inbox', 'calendar', 'notes', 'library']) {
		await expect(at(page, `rail-${id}`)).toBeVisible();
	}
	await expect(at(page, 'rail-workbench')).toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'workspace-deck')).toBeVisible();
	await expect(at(page, 'pane-p-main')).toBeVisible();

	const shellBox0 = await at(page, 'workbench-shell').boundingBox();
	const railBox = await at(page, 'shell-rail').boundingBox();
	const barBox = await at(page, 'telemetry-bar').boundingBox();
	const wsBox = await at(page, 'workspace-area').boundingBox();
	expect(shellBox0).not.toBeNull();
	expect(railBox).not.toBeNull();
	expect(barBox).not.toBeNull();
	expect(wsBox).not.toBeNull();
	expect(shellBox0!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height - 1);
	expect(railBox!.x).toBeGreaterThanOrEqual(shellBox0!.x);
	expect(railBox!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height - 1);
	expect(railBox!.x + railBox!.width).toBeLessThanOrEqual(wsBox!.x + 1);
	expect(railBox!.y + railBox!.height).toBeGreaterThanOrEqual(wsBox!.y + wsBox!.height - 1);
	const libraryBox = await at(page, 'rail-library').boundingBox();
	const newLensBox = await at(page, 'rail-new-lens').boundingBox();
	expect(libraryBox).not.toBeNull();
	expect(newLensBox).not.toBeNull();
	expect(newLensBox!.y).toBeGreaterThanOrEqual(libraryBox!.y + libraryBox!.height);
	expect(newLensBox!.y - (libraryBox!.y + libraryBox!.height)).toBeLessThanOrEqual(10);

	await at(page, 'btn-sidebar-left').click();
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await expect(at(page, 'nav-search')).toBeVisible();
	await at(page, 'btn-sidebar-right').click();
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await expect.poll(() => widthOf(page, 'sidebar-right')).toBeGreaterThan(200);
	await expect
		.poll(async () => {
			const shellBox = await at(page, 'workbench-shell').boundingBox();
			const rightBox = await at(page, 'sidebar-right').boundingBox();
			if (!shellBox || !rightBox) return false;
			return rightBox.x + rightBox.width <= shellBox.x + shellBox.width + 1;
		})
		.toBe(true);

	await at(page, 'rail-inbox').click();
	await expect(at(page, 'lens-sidebar-label')).toHaveText('Inbox');
	await expect(at(page, 'btn-sidebar-expand-lens')).toBeVisible();
	await expect(at(page, 'rail-inbox')).toHaveAttribute('aria-pressed', 'true');
	await expect(at(page, 'rail-workbench')).toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'workspace-deck')).toBeVisible();
	await expect(at(page, 'pane-p-main')).toBeVisible();
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await expect(at(page, 'sidebar-right-title')).toHaveText('Turtle');
	await expect(at(page, 'nav-search')).toHaveCount(0);
	await expect(at(page, 'telemetry-bar')).toBeVisible();

	await at(page, 'btn-sidebar-expand-lens').click();
	await expect(at(page, 'rail-inbox')).toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'rail-workbench')).not.toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'lens-main-label')).toHaveText('Inbox');
	await expect(at(page, 'workspace-deck')).toBeHidden();
	await expect(at(page, 'pane-p-main')).toBeHidden();

	const tabs = at(page, 'tabs-p-main').locator('[role="tab"]');
	const tabsBefore = await tabs.count();
	await at(page, 'rail-new-lens').click();
	await expect(at(page, 'rail-custom-1')).toBeVisible();
	await expect(at(page, 'rail-custom-1')).toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'lens-main-label')).toHaveText('New lens');
	await expect(at(page, 'lens-sidebar-label')).toHaveText('New lens');
	await expect(at(page, 'workspace-deck')).toBeHidden();
	await expect(tabs).toHaveCount(tabsBefore);

	await at(page, 'rail-workbench').click();
	await expect(at(page, 'workspace-deck')).toBeVisible();
	await page.keyboard.press('Meta+Alt+ArrowDown');
	await expect(at(page, 'lens-main-label')).toHaveText('Inbox');
	await expect(at(page, 'rail-inbox')).toHaveAttribute('aria-current', 'page');
	await page.keyboard.press('Meta+Alt+ArrowUp');
	await expect(at(page, 'workspace-deck')).toBeVisible();
	await expect(at(page, 'rail-workbench')).toHaveAttribute('aria-current', 'page');

	await page.waitForTimeout(250);
	await at(page, 'horizon-root').dispatchEvent('wheel', {
		deltaY: 100,
		metaKey: true,
		bubbles: true,
		cancelable: true
	});
	await expect(at(page, 'lens-main-label')).toHaveText('Inbox');
	await page.waitForTimeout(250);
	await at(page, 'horizon-root').dispatchEvent('wheel', {
		deltaY: -100,
		metaKey: true,
		bubbles: true,
		cancelable: true
	});
	await expect(at(page, 'workspace-deck')).toBeVisible();

	// Horizontal Super + two-finger wheel cycles workspaces through the same gesture path.
	await page.waitForTimeout(250);
	await at(page, 'horizon-root').dispatchEvent('wheel', {
		deltaX: 100,
		metaKey: true,
		bubbles: true,
		cancelable: true
	});
	await expect(at(page, 'tab-d2-scratch')).toBeVisible();
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2000 });
	await page.waitForTimeout(250);
	await at(page, 'horizon-root').dispatchEvent('wheel', {
		deltaX: -100,
		metaKey: true,
		bubbles: true,
		cancelable: true
	});
	await expect(at(page, 'tab-v-main')).toBeVisible();
	await expect(at(page, 'workspace-outgoing')).toHaveCount(0, { timeout: 2000 });

	await at(page, 'rail-agent').click();
	await expect(at(page, 'rail-agent')).toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await expect(at(page, 'sidebar-right-title')).toHaveText('Turtle');
	await expect(at(page, 'agent-panel-label')).toHaveText('Turtle agent');
	await expect(at(page, 'workspace-deck')).toBeHidden();
	await expect(at(page, 'rail-agent')).toBeVisible();
	await expect(at(page, 'telemetry-bar')).toBeVisible();
	await expect
		.poll(async () => {
			const leftBox = await at(page, 'sidebar-left').boundingBox();
			const rightDisplayBox = await at(page, 'sidebar-right').boundingBox();
			if (!leftBox || !rightDisplayBox) return false;
			return (
				rightDisplayBox.width > 800 &&
				Math.abs(leftBox.x + leftBox.width + 6 - rightDisplayBox.x) < 1
			);
		})
		.toBe(true);
	const agentTopBox = await at(page, 'telemetry-bar').boundingBox();
	const agentRightBox = await at(page, 'sidebar-right').boundingBox();
	expect(agentTopBox).not.toBeNull();
	expect(agentRightBox).not.toBeNull();
	expect(agentRightBox!.y).toBeGreaterThanOrEqual(agentTopBox!.y + agentTopBox!.height - 1);
	expect(agentRightBox!.x).toBeGreaterThan(agentTopBox!.x);
	expect(agentRightBox!.x + agentRightBox!.width).toBeLessThanOrEqual(
		agentTopBox!.x + agentTopBox!.width + 1
	);
	const agentShellBox = await at(page, 'workbench-shell').boundingBox();
	expect(agentShellBox).not.toBeNull();
	expect(agentShellBox!.x + agentShellBox!.width - (agentRightBox!.x + agentRightBox!.width)).toBeCloseTo(7, 0);
	expect(agentShellBox!.y + agentShellBox!.height - (agentRightBox!.y + agentRightBox!.height)).toBeCloseTo(7, 0);
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await expect(at(page, 'agent-history')).toBeVisible();
	await expect(at(page, 'agent-shell')).toHaveCount(0);
	await expect(at(page, 'agent-history-title')).toHaveText('History');
	await expect(at(page, 'agent-history-item-1')).toBeVisible();
	// Wait for the animated sidebar widths to settle before asserting exact edge alignment.
	await expect
		.poll(async () => {
			return await page.evaluate(() => {
				const left = document.querySelector('[data-name="sidebar-left"]')?.getBoundingClientRect();
				const right = document.querySelector('[data-name="sidebar-right"]')?.getBoundingClientRect();
				if (!left || !right) return Number.POSITIVE_INFINITY;
				return Math.abs(left.x + left.width + 6 - right.x);
			});
		})
		.toBeLessThanOrEqual(1);
	const sharedSidebarBox = await at(page, 'sidebar-left').boundingBox();
	const historyBox = await at(page, 'agent-history').boundingBox();
	const agentPanelBox = await at(page, 'agent-panel').boundingBox();
	expect(sharedSidebarBox).not.toBeNull();
	expect(historyBox).not.toBeNull();
	expect(agentPanelBox).not.toBeNull();
	expect(sharedSidebarBox!.y).toBeGreaterThanOrEqual(agentTopBox!.y + agentTopBox!.height - 1);
	expect(historyBox!.x).toBeGreaterThanOrEqual(sharedSidebarBox!.x - 1);
	expect(historyBox!.x + historyBox!.width).toBeLessThanOrEqual(
		sharedSidebarBox!.x + sharedSidebarBox!.width + 1
);
	expect(sharedSidebarBox!.x + sharedSidebarBox!.width).toBeLessThanOrEqual(agentPanelBox!.x + 1);
	expect(historyBox!.width).toBeGreaterThanOrEqual(200);

	await at(page, 'rail-inbox').click();
	await expect(at(page, 'lens-main-label')).toHaveText('Inbox');
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await expect(at(page, 'sidebar-right-title')).toHaveText('Turtle');
	await expect.poll(() => widthOf(page, 'sidebar-right')).toBeLessThan(400);

	await expect(at(page, 'agent-fullscreen')).toBeVisible();
	await at(page, 'agent-fullscreen').click();
	await expect(at(page, 'rail-agent')).toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'workspace-deck')).toBeHidden();
	await expect
		.poll(async () => widthOf(page, 'sidebar-right'))
		.toBeGreaterThan(700);
	await at(page, 'agent-fullscreen').click();
	await expect(at(page, 'rail-workbench')).toHaveAttribute('aria-current', 'page');
	await expect(at(page, 'workspace-deck')).toBeVisible();
	await expect.poll(() => widthOf(page, 'sidebar-right')).toBeLessThan(400);

	expect(errors).toEqual([]);
});

test('formula sheet live edit, invalid fallback, reset, and persistence on the web target', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await expect(at(page, 'formula-probe-snappy')).toHaveText(/0\.\d+/);
	const baseline = await at(page, 'formula-probe-snappy').textContent();
	const baselineDuration = await at(page, 'formula-probe-duration').textContent();
	expect(baselineDuration).toMatch(/^\d+$/);
	expect(baselineDuration).not.toBe('240');

	const api = () =>
		page.evaluate(() => (window as unknown as { horizonFormulas?: unknown }).horizonFormulas != null);
	expect(await api()).toBe(true);

	const linear = await page.evaluate(() =>
		(
			window as unknown as {
				horizonFormulas: { setFormula: (path: string, expression: string) => { ok: boolean } };
			}
		).horizonFormulas.setFormula('curves.snappy', '$t')
	);
	expect(linear.ok).toBe(true);
	await expect(at(page, 'formula-probe-snappy')).toHaveText('0.500000');

	const invalid = await page.evaluate(() =>
		(
			window as unknown as {
				horizonFormulas: {
					setFormula: (path: string, expression: string) => { ok: boolean; errors: { error: string }[] };
				};
			}
		).horizonFormulas.setFormula('curves.snappy', '$unknown($t)')
	);
	expect(invalid.ok).toBe(false);
	expect(invalid.errors[0].error.length).toBeGreaterThan(0);
	await expect(at(page, 'formula-probe-snappy')).toHaveText('0.500000');

	const duration = await page.evaluate(() =>
		(
			window as unknown as {
				horizonFormulas: { setFormula: (path: string, expression: string) => { ok: boolean } };
			}
		).horizonFormulas.setFormula('tree.tabsMove.durationMs', '240')
	);
	expect(duration.ok).toBe(true);
	await expect(at(page, 'formula-probe-duration')).toHaveText('240');

	const stored = await page.evaluate(() => localStorage.getItem('horizon-formula-sheet:v1'));
	expect(stored).toContain('curves.snappy');
	expect(stored).not.toContain('horizon-settings-extra');

	await page.reload();
	await expect(at(page, 'pane-p-main')).toBeVisible();
	await expect(at(page, 'formula-probe-snappy')).toHaveText('0.500000');
	await expect(at(page, 'formula-probe-duration')).toHaveText('240');

	const reset = await page.evaluate(() =>
		(
			window as unknown as {
				horizonFormulas: { resetFormulas: () => { ok: boolean } };
			}
		).horizonFormulas.resetFormulas()
	);
	expect(reset.ok).toBe(true);
	await expect(at(page, 'formula-probe-snappy')).toHaveText(baseline ?? '');
	await expect(at(page, 'formula-probe-duration')).toHaveText(baselineDuration ?? '');
	const cleared = await page.evaluate(() => localStorage.getItem('horizon-formula-sheet:v1'));
	expect(cleared).toBeNull();

	expect(errors).toEqual([]);
});

test('default web build leaves horizonFormulas unset', async ({ page }) => {
	ensureProdBundle();
	await page.route('**/dist/horizon/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/horizon-e2e-prod/web.mjs', contentType: 'text/javascript' })
	);
	await page.goto('/apps/compositor/web.html');
	await expect(at(page, 'pane-p-main')).toBeVisible();
	const exposed = await page.evaluate(
		() => (window as unknown as { horizonFormulas?: unknown }).horizonFormulas != null
	);
	expect(exposed).toBe(false);
	const stageExposed = await page.evaluate(
		() =>
			(window as unknown as { horizonStage?: unknown; horizonStageCommands?: unknown }).horizonStage != null ||
			(window as unknown as { horizonStage?: unknown; horizonStageCommands?: unknown }).horizonStageCommands != null
	);
	expect(stageExposed).toBe(false);
});

test('DEVTOOLS web build exposes horizonStageCommands and live shortcut remap', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const commands = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: { stageCommands: () => { id: string }[] };
			}
		).horizonStageCommands.stageCommands()
	);
	expect(commands.some((c) => c.id === 'workspace.create')).toBe(true);
	expect(commands.some((c) => c.id === 'settings.patch')).toBe(true);
	expect(commands.some((c) => c.id === 'shortcuts.set')).toBe(true);

	const snapBefore = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: { stageSnapshot: () => { desks: unknown[]; settings: { material: string }; shortcuts: unknown[] } };
			}
		).horizonStageCommands.stageSnapshot()
	);
	expect(snapBefore.desks.length).toBeGreaterThan(0);
	expect(snapBefore.shortcuts.length).toBeGreaterThan(0);

	const created = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => {
						ok: boolean;
						data?: { activeDesk: number; name: string };
					};
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'workspace.create', args: { name: 'Agent Desk' } })
	);
	expect(created.ok).toBe(true);
	expect(created.data?.name).toBe('Agent Desk');

	const solid = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => { ok: boolean };
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'settings.patch', args: { patch: { material: 'solid' } } })
	);
	expect(solid.ok).toBe(true);

	const badPatch = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => { ok: boolean };
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'settings.patch', args: { patch: { rim: 'lit', tabH: 999 } } })
	);
	expect(badPatch.ok).toBe(false);

	const snapAfterPatch = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: { stageSnapshot: () => { settings: { material: string; rim: string } } };
			}
		).horizonStageCommands.stageSnapshot()
	);
	expect(snapAfterPatch.settings.material).toBe('solid');
	expect(snapAfterPatch.settings.rim).toBe('hairline');

	const remapped = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => { ok: boolean };
				};
			}
		).horizonStageCommands.runStageCommand({
			command: 'shortcuts.set',
			args: { overrides: { 'commandPalette.toggle': 'Mod+K' } }
		})
	);
	expect(remapped.ok).toBe(true);

	await page.keyboard.press('Meta+k');
	await expect(at(page, 'command-palette')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(at(page, 'command-palette')).toHaveCount(0);

	expect(errors).toEqual([]);
});

test('Trellis Hub sync applies valid remote settings and surfaces Problems for invalid formulas', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') {
			const text = message.text();
			if (text.includes('404 (Not Found)')) return;
			errors.push(text);
		}
	});

	await page.route('http://127.0.0.1:49999/**', (route) => {
		const url = route.request().url();
		if (url.includes('horizon%3Asettings%3Adefault')) {
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({
					id: 'horizon:settings:default',
					type: 'HorizonSettings',
					settings: { material: 'solid' }
				})
			});
		}
		if (url.includes('horizon%3Aformula-sheet%3Adefault')) {
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({
					id: 'horizon:formula-sheet:default',
					type: 'HorizonFormulaSheet',
					overrides: { 'curves.snappy': '$unknown($t)' }
				})
			});
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/json',
			body: JSON.stringify({ error: 'Not found' })
		});
	});

	const connected = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => { ok: boolean };
				};
			}
		).horizonStageCommands.runStageCommand({
			command: 'trellis.connect',
			args: { url: 'http://127.0.0.1:49999' }
		})
	);
	expect(connected.ok).toBe(true);

	const synced = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					trellisSync: (p: { direction?: string }) => Promise<{
						ok: boolean;
						pulled: { settings: boolean; formulas: boolean };
						problems: { entityId: string; path: string; message: string }[];
					}>;
				};
			}
		).horizonStageCommands.trellisSync({ direction: 'pull' })
	);
	expect(synced.ok).toBe(true);
	expect(synced.problems.some((p) => p.entityId === 'horizon:formula-sheet:default' && p.path === 'curves.snappy')).toBe(true);

	const snap = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: { stageSnapshot: () => { settings: { material: string } } };
			}
		).horizonStageCommands.stageSnapshot()
	);
	expect(snap.settings.material).toBe('solid');

	await expect(at(page, 'btn-problems')).toBeVisible();
	await at(page, 'btn-problems').click();
	await expect(at(page, 'problems-panel')).toBeVisible();
	await expect(at(page, 'problems-panel')).toContainText('curves.snappy');

	await page.keyboard.press('Escape');
	await expect(at(page, 'problems-panel')).toHaveCount(0);

	const disconnected = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string }) => { ok: boolean };
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'trellis.disconnect' })
	);
	expect(disconnected.ok).toBe(true);

	expect(errors).toEqual([]);
});

test('Trellis SSE stream pushes remote settings live into the browser target', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') {
			const text = message.text();
			if (text.includes('404 (Not Found)')) return;
			errors.push(text);
		}
	});

	let settingsMaterial = 'glass';
	await page.route('http://127.0.0.1:49998/**', (route) => {
		const url = route.request().url();
		if (url.endsWith('/events')) {
			settingsMaterial = 'solid';
			return route.fulfill({
				status: 200,
				contentType: 'text/event-stream',
				body: 'event: entity\ndata: {"entityId":"horizon:settings:default","clientId":"agent:remote"}\n\n'
			});
		}
		if (url.includes('horizon%3Asettings%3Adefault')) {
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({
					id: 'horizon:settings:default',
					type: 'HorizonSettings',
					settings: { material: settingsMaterial }
				})
			});
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/json',
			body: JSON.stringify({ error: 'Not found' })
		});
	});

	const conn = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => { ok: boolean };
				};
			}
		).horizonStageCommands.runStageCommand({
			command: 'trellis.connect',
			args: { url: 'http://127.0.0.1:49998', stream: 'sse' }
		})
	);
	expect(conn.ok).toBe(true);

	await page.waitForFunction(() => {
		const snap = (
			window as unknown as {
				horizonStageCommands: { stageSnapshot: () => { settings: { material: string } } };
			}
		).horizonStageCommands.stageSnapshot();
		return snap.settings.material === 'solid';
	});

	await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: { runStageCommand: (p: { command: string }) => { ok: boolean } };
			}
		).horizonStageCommands.runStageCommand({ command: 'trellis.disconnect' })
	);
	expect(errors).toEqual([]);
});

test('adding a new tab after reload keeps unique ids without duplicate-key errors', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await at(page, 'tab-add-p-main').click();
	await expect(at(page, 'tab-v-101')).toBeVisible();
	// Wait for debounced stage persistence (250ms).
	await page.waitForFunction(() => {
		const raw = localStorage.getItem('horizon-stage-snapshot:v1');
		return Boolean(raw && raw.includes('v-101'));
	});

	await page.reload();
	await expect(at(page, 'tab-v-101')).toBeVisible();

	await at(page, 'tab-add-p-main').click();
	await page.keyboard.press('Meta+t');

	await expect(at(page, 'tab-v-102')).toBeVisible();
	await expect(at(page, 'tab-v-103')).toBeVisible();

	const snap = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					stageSnapshot: () => { desks: { root: { views?: { tabs?: string[] }[] } }[] };
				};
			}
		).horizonStageCommands.stageSnapshot()
	);
	const pMainTabs = snap.desks[0]?.root?.views?.[0]?.tabs ?? [];
	expect(new Set(pMainTabs).size).toBe(pMainTabs.length);
	expect(errors).toEqual([]);
});

test('new group tab starts with one child pane and survives an immediate reload', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await at(page, 'pane-menu-p-main').click();
	await at(page, 'pane-menu-new-group').click();
	await expect.poll(() => countPrefix(page, 'group-pane-gp-')).toBe(1);
	await expect(at(page, 'pane-p-top')).toBeVisible();

	// Reload without waiting for the 250ms debounce: local persistence must already hold.
	await page.reload();
	await expect(at(page, 'pane-p-main')).toBeVisible();
	await expect.poll(() => countPrefix(page, 'group-pane-gp-')).toBe(1);
	await expect(page.locator('[data-name^="group-tabbar-"]')).toHaveCount(1);
	expect(errors).toEqual([]);
});

test('command palette executes StageCommands and undoes last mutation', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const patched = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => {
						ok: boolean;
						meta: { revision: number };
					};
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'settings.patch', args: { patch: { material: 'solid' } } })
	);
	expect(patched.ok).toBe(true);
	expect(patched.meta.revision).toBeGreaterThanOrEqual(1);

	await page.keyboard.press('Meta+Space');
	await expect(at(page, 'command-palette')).toBeVisible();
	await expect(at(page, 'command-palette-undo')).toBeVisible();
	await at(page, 'command-palette-input').fill('undo');
	await at(page, 'command-palette-input').press('Enter');
	await expect(at(page, 'command-palette')).toHaveCount(0);

	const afterUndo = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: { stageSnapshot: () => { settings: { material: string } } };
			}
		).horizonStageCommands.stageSnapshot()
	);
	expect(afterUndo.settings.material).toBe('glass');

	await page.keyboard.press('Meta+Space');
	await expect(at(page, 'command-palette')).toBeVisible();
	await at(page, 'command-palette-input').fill('Open settings');
	await at(page, 'command-palette-input').press('Enter');
	await expect(at(page, 'settings-dialog')).toBeVisible();
	expect(errors).toEqual([]);
});

test('desk.applyRecipe builds a coding desk and stage.undo restores the previous layout', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const applied = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => {
						ok: boolean;
						data?: { paneCount: number; tabCount: number };
					};
				};
			}
		).horizonStageCommands.runStageCommand({
			command: 'desk.applyRecipe',
			args: { preset: 'coding', name: 'Code Desk', icon: 'code' }
		})
	);
	expect(applied.ok).toBe(true);
	expect(applied.data?.paneCount).toBe(3);
	expect(applied.data?.tabCount).toBe(4);
	await expect.poll(() => page.locator('[data-name^="pane-p-"]').count()).toBe(3);
	await expect(at(page, 'ws-btn-1')).toContainText('Code Desk');

	const undone = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string }) => { ok: boolean; data?: { command: string } };
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'stage.undo' })
	);
	expect(undone.ok).toBe(true);
	expect(undone.data?.command).toBe('desk.applyRecipe');
	await expect(at(page, 'pane-p-main')).toBeVisible();
	expect(errors).toEqual([]);
});

test('in-shell agent pane runs local /desk slash commands and handles live SSE tool approval', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	let answerBody: unknown = null;
	await page.route('http://127.0.0.1:4399/**', async (route) => {
		const req = route.request();
		const url = new URL(req.url());
		if (req.method() === 'POST' && url.pathname === '/api/auth/redeem') {
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ token: 'e2e-tok' })
			});
		}
		if (req.method() === 'GET' && url.pathname === '/api/chats') {
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ chats: [{ id: 'c1', title: 'Dogfood' }] })
			});
		}
		if (req.method() === 'POST' && url.pathname === '/api/chats') {
			return route.fulfill({
				status: 201,
				contentType: 'application/json',
				body: JSON.stringify({ chat: { id: 'c1', title: 'Dogfood' } })
			});
		}
		if (req.method() === 'GET' && url.pathname === '/api/chats/c1/events') {
			const sse = [
				`data: ${JSON.stringify({
					type: 'snapshot',
					messages: [
						{ id: 'u-0', role: 'user', parts: [{ type: 'text', text: 'Inspect the stage' }] },
						{
							id: 'a-0',
							role: 'assistant',
							parts: [
								{ type: 'tool-call', id: 'tc-0', toolName: 'stage_snapshot', args: {} },
								{ type: 'tool-result', id: 'tc-0', result: 'history done' }
							]
						},
						{ id: 'u-1', role: 'user', parts: [{ type: 'text', text: 'Run the recipe' }] }
					],
					status: 'ready',
					error: null
				})}`,
				`data: ${JSON.stringify({
					type: 'message',
					message: {
						id: 'a-1',
						role: 'assistant',
						parts: [
							{ type: 'tool-call', id: 'tc-1', toolName: 'stage_snapshot', args: {} },
							{ type: 'tool-result', id: 'tc-1', result: '3 panes ready' },
							{
								type: 'questionnaire',
								id: 'q-1',
								status: 'pending',
								items: [
									{
										name: 'decision',
										prompt: 'Run stage_run_command?',
										description: 'desk.applyRecipe',
										choices: [
											{ label: 'Approve', value: 'approve' },
											{ label: 'Deny', value: 'deny' }
										]
									}
								]
							}
						]
					}
				})}`,
				`data: ${JSON.stringify({ type: 'delta', messageId: 'a-1', part: 'text', text: 'Awaiting your approval.' })}`,
				`data: ${JSON.stringify({ type: 'status', status: 'awaiting-input', error: null })}`
			].join('\n\n') + '\n\n';
			return route.fulfill({
				status: 200,
				contentType: 'text/event-stream',
				headers: { 'cache-control': 'no-cache' },
				body: sse
			});
		}
		if (req.method() === 'POST' && url.pathname === '/api/chats/c1/answers') {
			answerBody = req.postDataJSON();
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ ok: true })
			});
		}
		return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
	});

	await at(page, 'btn-sidebar-right').click();
	await expect(at(page, 'agent-panel')).toBeVisible();
	await expect(at(page, 'agent-panel-label')).toHaveText('Turtle agent');

	// Offline local slash command mutates stage live.
	await at(page, 'agent-prompt-input').click();
	await page.keyboard.type('/desk coding Live Desk');
	await at(page, 'agent-prompt-input').press('Enter');
	await expect(at(page, 'chat-scroller')).toBeVisible();
	await expect(at(page, 'chat-scroller')).toContainText('/desk coding Live Desk');
	await expect(at(page, 'chat-scroller')).toContainText('Applied desk recipe');
	await expect.poll(() => page.locator('[data-name^="pane-p-"]').count()).toBe(3);
	await expect(at(page, 'ws-btn-1')).toContainText('Live Desk');

	// Connect to mocked turtle-agent server and verify Trace + approval card.
	await at(page, 'agent-connect-toggle').click();
	await at(page, 'agent-url-input').fill('http://127.0.0.1:4399');
	await at(page, 'agent-pair-input').fill('PAIR-E2E');
	await at(page, 'agent-connect-btn').click();

	await expect(at(page, 'agent-run-a-1')).toBeVisible();
	await expect(at(page, 'agent-run-a-1')).toContainText('stage snapshot');
	await expect(at(page, 'agent-run-a-1')).toContainText('Waiting for approval');
	await expect(at(page, 'agent-run-a-1')).not.toContainText('Run stage_run_command?');
	await expect(at(page, 'agent-run-a-1').locator('[data-collapsible-root]').first()).toHaveAttribute(
		'data-state',
		'open'
	);
	const history = at(page, 'agent-run-a-0');
	await expect(history).toBeVisible();
	await expect(history.locator('[data-collapsible-root]').first()).toHaveAttribute('data-state', 'closed');
	await expect(history).not.toContainText('history done');
	await history.locator('[data-slot="trace-collapsible-trigger"]').first().click();
	await expect(history.locator('[data-collapsible-root]').first()).toHaveAttribute('data-state', 'open');
	await expect(history).toContainText('history done');
	await expect(at(page, 'agent-approval-card')).toBeVisible();
	await expect(at(page, 'agent-approval-card')).toContainText('Run stage_run_command?');
	await expect(at(page, 'agent-approve')).toBeVisible();
	await at(page, 'agent-approve').click();
	await expect.poll(() => answerBody).toEqual({ id: 'q-1', answers: { decision: 'approve' } });

	expect(errors).toEqual([]);
});

test('entity.open binds a URI-backed tab in ViewCard, entity.resolve finds it, and stage.undo reverts it', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const opened = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => {
						ok: boolean;
						data?: { viewId: string; uri: string; reused: boolean };
					};
				};
			}
		).horizonStageCommands.runStageCommand({
			command: 'entity.open',
			args: { uri: 'trellis://entity/roadmap', title: 'Roadmap' }
		})
	);
	expect(opened.ok).toBe(true);
	expect(opened.data?.uri).toBe('trellis://entity/roadmap');
	const viewId = opened.data?.viewId ?? '';
	await expect(at(page, `view-uri-${viewId}`)).toHaveText('trellis://entity/roadmap');

	const resolved = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => {
						ok: boolean;
						data?: { items: Array<{ uri: string; title: string }> };
					};
				};
			}
		).horizonStageCommands.runStageCommand({
			command: 'entity.resolve',
			args: { query: '#Roadmap' }
		})
	);
	expect(resolved.ok).toBe(true);
	expect(resolved.data?.items[0]?.uri).toBe('trellis://entity/roadmap');

	const undone = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string }) => { ok: boolean; data?: { command: string } };
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'stage.undo' })
	);
	expect(undone.ok).toBe(true);
	expect(undone.data?.command).toBe('entity.open');
	await expect(at(page, `view-uri-${viewId}`)).toHaveCount(0);
	expect(errors).toEqual([]);
});

test.describe('view projection', () => {
	test('prose, terminal, and browser wells render in ViewCard', async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('console', (message) => {
			if (message.type() === 'error') errors.push(message.text());
		});

		const run = (args: Record<string, unknown>) =>
			page.evaluate((a) => {
				return (
					window as unknown as {
						horizonStageCommands: {
							runStageCommand: (p: {
								command: string;
								args?: Record<string, unknown>;
							}) => { ok: boolean; data?: { viewId: string } };
						};
					}
				).horizonStageCommands.runStageCommand({ command: 'entity.open', args: a });
			}, args);

		const prose = await run({ uri: 'file://DESIGN.md', title: 'Design' });
		expect(prose.ok).toBe(true);
		const proseId = prose.data?.viewId ?? '';
		const proseCard = at(page, `view-card-${proseId}`);
		await expect(proseCard.locator('[data-name="view-prose"]')).toBeVisible();
		await expect(proseCard.locator('[data-name="view-prose"]')).toContainText('design contract', {
			ignoreCase: true
		});

		const term = await run({ uri: 'terminal://demo', title: 'Shell' });
		expect(term.ok).toBe(true);
		const termId = term.data?.viewId ?? '';
		const termCard = at(page, `view-card-${termId}`);
		await expect(termCard.locator('[data-name="view-terminal"]')).toBeVisible();
		await expect(termCard.locator('[data-name="view-terminal"]')).toContainText('desk.applyRecipe');

		const browser = await run({ uri: 'https://example.com', title: 'Example' });
		expect(browser.ok).toBe(true);
		const browserId = browser.data?.viewId ?? '';
		const browserCard = at(page, `view-card-${browserId}`);
		await expect(browserCard.locator('[data-name="view-browser"]')).toBeVisible();
		await expect(browserCard.locator('[data-name="view-browser"] iframe')).toHaveAttribute(
			'src',
			'https://example.com'
		);

		expect(errors).toEqual([]);
	});
});

test('mention input and pane location bar render portal popups and open entities via keyboard', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	// Mention input inside CompanionSidebar renders <portal> popup and inserts mention on Enter.
	await at(page, 'btn-sidebar-right').click();
	const prompt = at(page, 'agent-prompt-input');
	await prompt.click();
	await prompt.fill('check @Horizon');
	await expect(at(page, 'mention-popup')).toBeVisible();
	await expect(at(page, 'mention-popup-item-0')).toContainText('Horizon Roadmap');
	await prompt.press('Enter');
	await expect(prompt).toHaveValue('check @[Horizon Roadmap](trellis://entity/horizon-roadmap) ');
	await expect(at(page, 'mention-popup')).toHaveCount(0);

	// Pane toolbar location bar renders <portal> popup above pane chrome and opens entity on Enter.
	const locInput = at(page, 'pane-toolbar-p-main-text');
	await locInput.click();
	await locInput.fill('Horizon');
	await expect(at(page, 'pane-toolbar-p-main-popup')).toBeVisible();
	await expect(at(page, 'pane-toolbar-p-main-popup-item-0')).toContainText('Horizon Roadmap');
	await locInput.press('Enter');
	await expect(at(page, 'pane-toolbar-p-main-popup')).toHaveCount(0);
	await expect(page.locator('[data-name^="view-uri-"]').filter({ hasText: 'trellis://entity/horizon-roadmap' })).toBeVisible();

	expect(errors).toEqual([]);
});

test('geometry formula radiusLayer2 updates pane borderRadius live and reverts on undo', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	const radiusOf = (name: string) =>
		at(page, name).evaluate((el) => getComputedStyle(el).borderRadius);

	expect(await radiusOf('pane-p-main')).toBe('10px');

	const setRes = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string; args?: Record<string, unknown> }) => {
						ok: boolean;
					};
				};
			}
		).horizonStageCommands.runStageCommand({
			command: 'formula.set',
			args: { path: 'geometry.radiusLayer2', expression: '18' }
		})
	);
	expect(setRes.ok).toBe(true);
	await expect.poll(() => radiusOf('pane-p-main')).toBe('18px');

	const undoRes = await page.evaluate(() =>
		(
			window as unknown as {
				horizonStageCommands: {
					runStageCommand: (p: { command: string }) => { ok: boolean; data?: { command: string } };
				};
			}
		).horizonStageCommands.runStageCommand({ command: 'stage.undo' })
	);
	expect(undoRes.ok).toBe(true);
	expect(undoRes.data?.command).toBe('formula.set');
	await expect.poll(() => radiusOf('pane-p-main')).toBe('10px');

	expect(errors).toEqual([]);
});

test('light scheme paints glass over the light solid bed', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await page.emulateMedia({ colorScheme: 'light' });
	await page.reload();
	await expect(at(page, 'pane-p-main')).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');

	const src = await at(page, 'wallpaper').getAttribute('src');
	expect(src).toContain('solid-light.png');
	const rootBg = await at(page, 'horizon-root').evaluate((el) => getComputedStyle(el).backgroundColor);
	expect(rootBg).toBe('rgb(235, 235, 235)');
	const label = await at(page, 'tab-label-v-main').evaluate((el) => getComputedStyle(el).color);
	expect(label).toBe('rgb(22, 22, 22)');

	expect(errors).toEqual([]);
});

test('rail context menu mirrors sidebars on right and tab menu deep-links to Tabs settings', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await at(page, 'btn-sidebar-left').click();
	await expect(at(page, 'sidebar-left').locator('[data-name="nav-search"]')).toBeVisible();

	// Right-click empty area near bottom of shell-rail (not a lens icon).
	const rail = at(page, 'shell-rail');
	const railBox = await rail.boundingBox();
	expect(railBox).not.toBeNull();
	await page.mouse.click(railBox!.x + railBox!.width / 2, railBox!.y + railBox!.height - 16, { button: 'right' });

	await expect(at(page, 'context-item-ctx-rail-pos-right')).toBeVisible();
	await expect(at(page, 'context-item-ctx-rail-mirror-sidebars')).toBeVisible();
	await expect(at(page, 'context-item-ctx-open-settings-shell')).toBeVisible();
	await expect(at(page, 'context-item-ctx-ws-reset')).toHaveCount(0);

	// Switch rail to right: menu stays open (inline control) and Navigator mirrors to sidebar-right.
	await at(page, 'context-item-ctx-rail-pos-right').click();
	await expect(at(page, 'sidebar-right').locator('[data-name="nav-search"]')).toBeVisible();
	await expect(at(page, 'sidebar-left')).toHaveCount(0);
	await expect(at(page, 'context-item-ctx-rail-mirror-sidebars')).toBeVisible();

	// Toggle mirroring off right inside the still-open menu: Navigator flips back to left.
	await at(page, 'context-item-ctx-rail-mirror-sidebars').click();
	await expect(at(page, 'sidebar-left').locator('[data-name="nav-search"]')).toBeVisible();
	await at(page, 'context-menu-catcher').dispatchEvent('pointerdown', { bubbles: true, cancelable: true });

	// Double-click already-open Inbox peek icon: promotes straight to stage without closing sidebar.
	await at(page, 'rail-inbox').click();
	await expect(at(page, 'lens-sidebar-label')).toHaveText('Inbox');
	await at(page, 'rail-inbox').dblclick();
	await expect(at(page, 'lens-main-label')).toHaveText('Inbox');
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await at(page, 'rail-workbench').click();
	await expect(at(page, 'workspace-deck')).toBeVisible();

	// Right-click a tab: projected tab settings + deep-link to Tabs settings section.
	await at(page, 'tab-v-main').click({ button: 'right' });
	await expect(at(page, 'context-item-ctx-collapse-tabs')).toBeVisible();
	await expect(at(page, 'context-item-ctx-collapse-all-tabs')).toBeVisible();
	await expect(at(page, 'context-item-ctx-hide-tab-bar')).toBeVisible();
	await expect(at(page, 'context-item-ctx-hide-toolbar')).toBeVisible();
	await at(page, 'context-item-ctx-open-settings-tabs').click();
	await expect(at(page, 'btn-hide-tabbar')).toBeVisible();

	expect(errors).toEqual([]);
});

test('web companion reports the runtime seam absent and never opens onboarding', async ({ page }) => {
	// Onboarding is desktop-only; the web companion must render without it.
	await expect(at(page, 'onboarding-dialog')).toHaveCount(0);
	await at(page, 'btn-settings').click();
	await expect(at(page, 'settings-dialog')).toBeVisible();
	await expect(at(page, 'btn-runtime-unavailable')).toBeVisible();
	await expect(at(page, 'btn-runtime-unavailable')).toBeDisabled();
	await expect(at(page, 'runtime-status-label')).toHaveText('Desktop only');
	await expect(at(page, 'btn-runtime-onboarding')).toHaveCount(0);
	await at(page, 'settings-close').click();
	await expect(at(page, 'settings-dialog')).toHaveCount(0);
});

test('mobile viewport forces bottom rail, mutually exclusive overlay drawers, and drill-down settings', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await page.setViewportSize({ width: 500, height: 800 });
	await expect(at(page, 'workbench-shell')).toBeVisible();

	// Rail adapts to bottom horizontally even when desktop setting prefers right.
	await expect
		.poll(async () => {
			const railBox = await at(page, 'shell-rail').boundingBox();
			const shellBox = await at(page, 'workbench-shell').boundingBox();
			if (!railBox || !shellBox) return false;
			return (
				railBox.width > railBox.height &&
				railBox.y + railBox.height >= shellBox.y + shellBox.height - 16
			);
		})
		.toBe(true);

	// Mutually exclusive overlay drawers + scrim dismiss.
	await at(page, 'btn-sidebar-left').click();
	await expect(at(page, 'sidebar-left')).toBeVisible();
	await expect(at(page, 'sidebar-overlay-scrim')).toBeVisible();
	await at(page, 'btn-sidebar-right').click();
	await expect(at(page, 'sidebar-right')).toBeVisible();
	await expect(at(page, 'sidebar-left')).toHaveCount(0);
	await at(page, 'sidebar-overlay-scrim').dispatchEvent('pointerdown', { bubbles: true, cancelable: true });
	await expect(at(page, 'sidebar-right')).toHaveCount(0);

	// Single-column Settings drill-down with back button.
	await at(page, 'tab-v-main').click({ button: 'right' });
	await at(page, 'context-item-ctx-open-settings-tabs').click();
	await expect(at(page, 'btn-hide-tabbar')).toBeVisible();
	await expect(at(page, 'btn-settings-back')).toBeVisible();
	await at(page, 'btn-settings-back').click();
	await expect(at(page, 'settings-nav-workspace')).toBeVisible();
	await expect(at(page, 'btn-hide-tabbar')).toHaveCount(0);

	expect(errors).toEqual([]);
});
