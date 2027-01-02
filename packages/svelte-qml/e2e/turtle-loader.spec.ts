import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_turtle_loader.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], {
		env: { ...process.env, APP: 'test/qml/TurtleLoaderApp.svelte', OUT_DIR: 'dist/turtle-loader-web' },
	});
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/turtle-loader-web/web.mjs', contentType: 'text/javascript' }),
	);
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const fillsOf = (page: Page, name: string) =>
	at(page, name)
		.locator('svg path')
		.evaluateAll((paths) => paths.map((p) => p.getAttribute('fill') ?? ''));

const isRed = (fill: string) => {
	const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(fill);
	if (!m) return false;
	const [r, g, b] = m.slice(1).map((v) => Number.parseInt(v, 16));
	return r > g + 20 && r > b + 20;
};

test('draws the Turtle mark and animates every tile', async ({ page }) => {
	const loader = at(page, 'loader');
	await expect(loader).toHaveAttribute('role', 'status');
	await expect(loader).toHaveAttribute('aria-label', 'Loading');
	const box = await loader.boundingBox();
	expect(box?.width).toBe(16);
	expect(box?.height).toBe(16);

	const svg = loader.locator('svg');
	await expect(svg).toHaveAttribute('viewBox', '0 0 800 800');
	const paths = svg.locator('path');
	await expect(paths).toHaveCount(7);
	const d = await paths.evaluateAll((items) => items.map((p) => p.getAttribute('d') ?? ''));
	for (const path of d) expect(path.startsWith('M')).toBeTruthy();

	const before = (await fillsOf(page, 'loader')).join(',');
	await expect.poll(async () => (await fillsOf(page, 'loader')).join(','), { timeout: 2_000 }).not.toBe(before);

	const slow = at(page, 'loader-slow');
	await expect(slow).toHaveAttribute('aria-label', 'Fetching');
	const slowBox = await slow.boundingBox();
	expect(slowBox?.width).toBe(32);
	expect(slowBox?.height).toBe(32);

	const distinct = await slow.locator('svg path').evaluateAll(async (items) => {
		const seen = items.map(() => new Set<string>());
		for (let round = 0; round < 16; round++) {
			items.forEach((item, i) => seen[i].add(item.getAttribute('fill') ?? ''));
			await new Promise((resolve) => setTimeout(resolve, 30));
		}
		return seen.map((set) => set.size);
	});
	for (const size of distinct) expect(size).toBeGreaterThan(1);

	await at(page, 'accent-btn').click();
	await expect(at(page, 'state')).toContainText('acc=1');
	await expect
		.poll(async () => (await fillsOf(page, 'loader')).some(isRed), { timeout: 2_000 })
		.toBe(true);
});

test('stops for reduced motion and resumes when it clears', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const loader = at(page, 'loader');
	await expect
		.poll(async () => {
			const fills = await fillsOf(page, 'loader');
			return fills.length === 7 && fills.every((fill) => fill === fills[0]);
		})
		.toBe(true);
	const still = (await fillsOf(page, 'loader')).join(',');
	await page.waitForTimeout(250);
	expect((await fillsOf(page, 'loader')).join(',')).toBe(still);
	expect(await loader.locator('svg path').first().getAttribute('fill')).toBe(still.split(',')[0]);

	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect.poll(async () => (await fillsOf(page, 'loader')).join(','), { timeout: 2_000 }).not.toBe(still);
});
