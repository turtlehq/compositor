import { expect, test } from '@playwright/test';
import { openNewWorkspaceChooser } from './helpers/workspace';

/** Default accent, both extremes, saturated primaries, and greys either side of the flip point. */
const ACCENTS = [
	'#3db8ff',
	'#0969da',
	'#e24b3a',
	'#ffffff',
	'#000000',
	'#ffe600',
	'#ff0000',
	'#00ff00',
	'#0000ff',
	'#8b5cf6',
	'#747474',
	'#777777'
];

test('primary button text stays readable (WCAG AA) on any accent', async ({ page }) => {
	await page.goto('/');
	const chooser = await openNewWorkspaceChooser(page);
	const button = chooser.getByRole('button', { name: 'Continue' });

	const ratios = await button.evaluate((el, accents) => {
		(el as HTMLElement).style.transition = 'none';
		const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		const luminance = (color: string) => {
			ctx.clearRect(0, 0, 1, 1);
			ctx.fillStyle = color;
			ctx.fillRect(0, 0, 1, 1);
			const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).map((v) => {
				const c = v / 255;
				return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
			}) as [number, number, number, number];
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		return accents.map((accent) => {
			document.documentElement.style.setProperty('--hl-local-accent', accent);
			const style = getComputedStyle(el);
			const bg = luminance(style.backgroundColor);
			const fg = luminance(style.color);
			const ratio = (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
			return { accent, bg: style.backgroundColor, fg: style.color, ratio };
		});
	}, ACCENTS);

	for (const { accent, bg, fg, ratio } of ratios) {
		expect(ratio, `${accent}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
	}
	// Guards against the accent override silently not reaching the button.
	expect(new Set(ratios.map((r) => r.bg)).size).toBe(ACCENTS.length);
});
