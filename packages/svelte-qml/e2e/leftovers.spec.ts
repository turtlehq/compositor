import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], { env: { ...process.env, APP: 'test/qml/LeftoversApp.svelte', OUT_DIR: 'dist/leftovers-web' } });
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) => route.fulfill({ path: 'dist/leftovers-web/web.mjs', contentType: 'text/javascript' }));
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replaceAll('+', '\\+')}( |$)`), { timeout: 2_000 });

test('pagination', async ({ page }) => {
	await at(page, 'next').click(); await says(page, 'page=2');
	await at(page, 'page-4').click(); await says(page, 'page=4');
	await expect(at(page, 'ellipsis').first()).toBeVisible();
	await at(page, 'prev').click(); await says(page, 'page=3');
	await at(page, 'page-3').press('ArrowRight'); await expect(at(page, 'page-4')).toBeFocused();
	await page.keyboard.press('Enter'); await says(page, 'page=4');
	await page.keyboard.press('Home'); await expect(at(page, 'prev')).toBeFocused();
	// Tab goes from one to the next, also once Next can't be used any more.
	await at(page, 'page-10').click(); await says(page, 'page=10');
	await at(page, 'page-9').focus(); await page.keyboard.press('Tab'); await expect(at(page, 'page-10')).toBeFocused();
});

test('PIN input', async ({ page }) => {
	const pin = at(page, 'pin');
	const press = async (cell: number) => {
		const box = (await at(page, `cell-${cell}`).boundingBox())!;
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	};
	const selected = () => pin.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart!, el.selectionEnd!));
	await press(0); await expect(pin).toBeFocused();
	await page.keyboard.type('12a'); await says(page, 'pin=12'); await expect(pin).toHaveValue('12');
	await page.keyboard.type('34'); await says(page, 'pin=1234'); await says(page, 'done=1234');
	// A full field: what is typed takes the place of the digit that is marked.
	await expect.poll(selected).toBe('4'); await page.keyboard.type('9'); await says(page, 'pin=1239');
	await page.keyboard.press('ArrowLeft'); await expect.poll(selected).toBe('3');
	await page.keyboard.press('ArrowLeft'); await expect.poll(selected).toBe('2');
	await page.keyboard.type('7'); await says(page, 'pin=1739');
	await press(0); await expect.poll(selected).toBe('1'); await page.keyboard.type('5'); await says(page, 'pin=5739');
	await press(2); await expect.poll(selected).toBe('3'); await page.keyboard.press('Backspace'); await says(page, 'pin=579');
});

test('PIN input: a pasted code', async ({ page }) => {
	const paste = (text: string) => page.evaluate((text) => document.execCommand('insertText', false, text), text);
	await at(page, 'code').focus();
	await page.keyboard.type('1'); await says(page, 'code=1');
	await paste('23-456'); await says(page, 'code=123456'); await expect(at(page, 'code')).toHaveValue('123456');
	await page.keyboard.press('ControlOrMeta+a'); await paste('654-321'); await says(page, 'code=654321');
	await at(page, 'code').fill('111-222'); await says(page, 'code=111222');
});

test('rating group', async ({ page }) => {
	await at(page, 'star-2').click(); await says(page, 'rating=3'); await expect(at(page, 'rating')).toBeFocused();
	await page.keyboard.press('ArrowRight'); await says(page, 'rating=4');
	await page.keyboard.press('Home'); await says(page, 'rating=0');
	await at(page, 'star-0').click(); await says(page, 'rating=1'); await at(page, 'star-0').click(); await says(page, 'rating=0');
	await at(page, 'half-3').click({ position: { x: 4, y: 12 } }); await says(page, 'half=3.5');
	await page.keyboard.type('1.5'); await says(page, 'half=1.5');
});

test('toolbar', async ({ page }) => {
	await at(page, 'italic').click(); await says(page, 'marks=bold+italic');
	await at(page, 'right').click(); await says(page, 'align=right');
	await at(page, 'bold').press('ArrowRight'); await expect(at(page, 'italic')).toBeFocused();
	await page.keyboard.press('Space'); await says(page, 'marks=bold');
	await page.keyboard.press('End'); await expect(at(page, 'ask')).toBeFocused();
	await page.keyboard.press('Enter'); await says(page, 'presses=1');
	// Undo is where Tab goes, and then can't be used: the next one takes over.
	await page.keyboard.press('ArrowRight'); await expect(at(page, 'undo')).toBeFocused();
	await page.keyboard.press('Enter');
	await at(page, 'half').focus(); await page.keyboard.press('Tab'); await expect(at(page, 'bold')).toBeFocused();
});

test('scroll area', async ({ page }) => {
	const scroll = (name: string) => at(page, name).evaluate((el) => [el.scrollLeft, el.scrollTop]);
	const box = async (name: string) => (await at(page, name).boundingBox())!;
	const bar = await box('always-bar');
	const thumb = await box('always-thumb');
	expect(thumb.y - bar.y).toBeCloseTo(2, 0); expect(thumb.width).toBeCloseTo(bar.width - 4, 0);
	// Hold the thumb, then press the end of the track.
	await page.mouse.move(bar.x + 6, bar.y + 6); await page.mouse.down(); expect((await scroll('always-view'))[1]).toBe(0);
	await page.mouse.move(bar.x + 6, bar.y + 16, { steps: 5 }); await page.mouse.up();
	await expect.poll(async () => Math.round((await box('always-thumb')).y - bar.y)).toBe(12);
	await page.mouse.click(bar.x + 6, bar.y + bar.height - 3);
	await expect.poll(async () => (await scroll('always-view'))[1]).toBeGreaterThan(150);
	await page.mouse.wheel(0, -1000); await expect.poll(async () => (await scroll('always-view'))[1]).toBe(0);

	await expect(at(page, 'hover-bar')).toHaveCount(0); await at(page, 'hover').hover(); await expect(at(page, 'hover-bar')).toBeVisible();
	await page.mouse.move(690, 690); await expect(at(page, 'hover-bar')).toHaveCount(0);

	await expect(at(page, 'scroll-bar')).toHaveCount(0); await at(page, 'scroll').hover({ position: { x: 20, y: 20 } });
	await page.mouse.wheel(0, 40); await expect(at(page, 'scroll-bar')).toBeVisible(); await expect(at(page, 'scroll-bar')).toHaveCount(0);

	const corner = await box('corner'); expect([corner.width, corner.height]).toEqual([8, 8]);
	const across = await box('both-x'); expect(across.x + across.width).toBeCloseTo(corner.x, 0);
	await page.mouse.click(across.x + across.width - 2, across.y + 4);
	await expect.poll(async () => (await scroll('both-view'))[0]).toBeGreaterThan(100);
});
