import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 15_000 });
test.use({ actionTimeout: 2_000 });

// The same page as test/qml/tst_ui_bits.qml, in place of the showcase.
test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], {
		env: { ...process.env, APP: 'test/qml/UiBitsApp.svelte', OUT_DIR: 'dist/ui-bits-web' },
	});
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/ui-bits-web/web.mjs', contentType: 'text/javascript' }),
	);
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);
const says = (page: Page, what: string) =>
	expect(at(page, 'state')).toContainText(new RegExp(`(^| )${what.replace('+', '\\+')}( |$)`), { timeout: 2_000 });

test('accordion and collapsible', async ({ page }) => {
	await expect(at(page, 'acc-body-p')).toHaveCount(0);
	await at(page, 'acc-p').click();
	await says(page, 'acc=p');
	await expect(at(page, 'acc-body-p')).toBeVisible();
	await at(page, 'acc-q').click();
	await says(page, 'acc=q');
	await expect(at(page, 'acc-body-p')).toHaveCount(0);
	await page.keyboard.press('ArrowUp');
	await expect(at(page, 'acc-p')).toBeFocused();
	await page.keyboard.press('Enter');
	await says(page, 'acc=p');

	await expect(at(page, 'coll-body')).toHaveCount(0);
	await at(page, 'coll-trig').click();
	await says(page, 'open=true');
	await expect(at(page, 'coll-body')).toBeVisible();
	await at(page, 'coll-trig').click();
	await says(page, 'open=false');
	await expect(at(page, 'coll-body')).toHaveCount(0);
});

test('radio group, toggle and toggle group', async ({ page }) => {
	await at(page, 'radio-a').click();
	await says(page, 'plan=a');
	await page.keyboard.press('ArrowDown');
	await says(page, 'plan=b');
	await page.keyboard.press('ArrowRight');
	await says(page, 'plan=c');
	await expect(at(page, 'radio-c')).toBeFocused();

	await at(page, 'toggle-bold').click();
	await says(page, 'bold=true');
	await at(page, 'toggle-bold').click();
	await says(page, 'bold=false');

	await at(page, 'tg-right').click();
	await says(page, 'align=right');
	await page.keyboard.press('ArrowRight');
	await expect(at(page, 'tg-left')).toBeFocused();
	await page.keyboard.press('Space');
	await says(page, 'align=left');

	await at(page, 'tgm-u').click();
	await at(page, 'tgm-s').click();
	await says(page, 'marks=u+s');
	await at(page, 'tgm-u').click();
	await says(page, 'marks=s');
});

test('label, textarea, progress, aspect ratio and avatar', async ({ page }) => {
	await at(page, 'lbl-chk').click();
	await says(page, 'chk=true');
	await at(page, 'lbl-note').click();
	await expect(at(page, 'ui-note')).toBeFocused();
	await page.keyboard.type('hi');
	await says(page, 'note=hi');

	const progBox = (await at(page, 'prog-det').boundingBox())!;
	const barBox = (await at(page, 'prog-det').locator('[data-progress-indicator]').boundingBox())!;
	expect(progBox.width).toBeCloseTo(160, 0);
	expect(barBox.width).toBeCloseTo(96, 1);

	await expect(at(page, 'prog-indet')).toHaveAttribute('data-indeterminate', '');
	expect((await at(page, 'ui-wide').boundingBox())!.height).toBeCloseTo(72, 0);

	await says(page, 'good=loaded');
	await says(page, 'bad=error');
	await expect(at(page, 'av-good-img')).toBeVisible();
	await expect(at(page, 'av-good-fb')).toHaveCount(0);
	await expect(at(page, 'av-bad-img')).toHaveCount(0);
	await expect(at(page, 'av-bad-fb')).toBeVisible();
});

