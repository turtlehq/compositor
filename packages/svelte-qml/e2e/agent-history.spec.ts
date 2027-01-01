import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ timeout: 20_000 });
test.use({ actionTimeout: 3_000 });

test.beforeAll(() => {
	execFileSync(process.execPath, ['build.mjs', '--web'], {
		env: { ...process.env, APP: 'examples/agent/App.svelte', OUT_DIR: 'dist/agent-history-web' },
	});
});
test.beforeEach(async ({ page }) => {
	await page.route('**/dist/web.mjs*', (route) =>
		route.fulfill({ path: 'dist/agent-history-web/web.mjs', contentType: 'text/javascript' }),
	);
	await page.goto('/web.html');
});

const at = (page: Page, name: string) => page.locator(`[data-name="${name}"]`);

test('agent history sidebar: list, search, open & continue, long chat windowing, new, delete', async ({ page }) => {
	// Desktop viewport: sidebar is docked
	await expect(at(page, 'chat-past-1')).toBeVisible();
	await expect(at(page, 'chat-past-2')).toBeVisible();
	await expect(at(page, 'chat-past-3')).toBeVisible();

	// Search filters list
	await at(page, 'chat-search').fill('wax');
	await expect(at(page, 'chat-past-1')).toBeVisible();
	await expect(at(page, 'chat-past-2')).toHaveCount(0);
	await at(page, 'chat-search').fill('');
	await expect(at(page, 'chat-past-2')).toBeVisible();

	// Open past chat and continue it
	await at(page, 'chat-past-1').click();
	await expect(at(page, 'chat-title')).toHaveText('Spring snowboard wax');
	await expect(page.getByText('What wax should I use for slushy spring snow?')).toBeVisible();

	const input = page.getByRole('textbox', { name: 'Message' });
	await input.fill('Any brush tips?');
	await input.press('Enter');
	await expect(page.getByText('Any brush tips?')).toBeVisible();
	await expect(page.getByText('This demo plays one scripted conversation')).toBeVisible();

	// Open 60-message chat: windowed with Show earlier messages
	await at(page, 'chat-past-2').click();
	await expect(at(page, 'load-older')).toContainText('48 more');
	await at(page, 'load-older').click();
	await expect(at(page, 'load-older')).toContainText('32 more');

	// Return to past-1 and confirm continuation persisted
	await at(page, 'chat-past-1').click();
	await expect(page.getByText('Any brush tips?')).toBeVisible();

	// New chat returns to empty state
	await at(page, 'new-chat').click();
	await expect(page.getByText('What’s going on?')).toBeVisible();

	// Delete past-3
	await at(page, 'chat-past-3').hover();
	await at(page, 'delete-past-3').click();
	await expect(at(page, 'chat-past-3')).toHaveCount(0);
});

