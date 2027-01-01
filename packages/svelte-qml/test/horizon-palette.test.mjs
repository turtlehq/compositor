import test from 'node:test';
import assert from 'node:assert/strict';
import {
	HL,
	HL_GLASS,
	HL_NESTED,
	HL_VAR,
	GLASS_VAR,
	NESTED_VAR,
	horizonDuskPalette,
	turtlePalette,
	paletteFromSystem,
	paletteVars,
	wallpaperSource,
	WALLPAPER_OPTIONS,
	sanitizeCssVars,
	applyHorizonCssVars,
	applyHorizonPalette
} from '../../../apps/compositor/src/theme/palette.js';
import { getThemeToken, resetThemeTokens } from '../src/css-vars.js';
import { HL as STATIC_HL, HL_GLASS as STATIC_GLASS, HL_NESTED as STATIC_NESTED } from '../../../apps/compositor/src/theme/tokens.js';

test('horizon palette tokens point at CSS variables', () => {
	assert.equal(HL.accent, `var(${HL_VAR.accent})`);
	assert.equal(HL_VAR.accent, '--hl-accent');
	assert.equal(HL_GLASS.borderSubtle, `var(${GLASS_VAR.borderSubtle})`);
	assert.equal(GLASS_VAR.borderSubtle, '--hl-glass-border-subtle');
	assert.equal(HL_NESTED.glass.layer2, `var(${NESTED_VAR.glass.layer2})`);
	assert.equal(NESTED_VAR.glass.layer2, '--hl-nested-glass-layer2');
});

test('horizonDuskPalette reproduces the original static tokens', () => {
	const p = horizonDuskPalette();
	assert.deepEqual(p.HL, STATIC_HL);
	assert.deepEqual(p.HL_GLASS, STATIC_GLASS);
	assert.deepEqual(p.HL_NESTED, STATIC_NESTED);
	const vars = paletteVars(p);
	assert.equal(vars['--hl-accent'], STATIC_HL.accent);
	assert.equal(vars['--hl-glass-border-subtle'], STATIC_GLASS.borderSubtle);
	assert.equal(vars['--hl-nested-solid-layer2'], STATIC_NESTED.solid.layer2);
});

test('turtlePalette follows the brand light/dark tokens', () => {
	const dark = turtlePalette('dark');
	assert.equal(dark.derivedFrom, 'turtle');
	assert.equal(dark.HL.layer0, '#060606');
	assert.equal(dark.HL.layer1, '#111111');
	assert.equal(dark.HL.layer2, '#191919');
	assert.equal(dark.HL.toolbarBg, '#101010');
	assert.equal(dark.HL.fg, '#fafafa');
	assert.equal(dark.HL.accent, '#7cbfa6');
	assert.equal(dark.HL.toneDanger, '#ed5a5a');
	const light = turtlePalette('light');
	assert.equal(light.scheme, 'light');
	assert.equal(light.HL.layer0, '#ebebeb');
	assert.equal(light.HL.fg, '#161616');
	assert.equal(light.HL.accent, '#4f8a74');
	// Glass surfaces are white-alpha in both schemes so stacked panes lighten.
	assert.match(dark.HL_GLASS.layer2, /^#[0-9a-f]{2}ffffff$/);
	assert.match(light.HL_GLASS.layer2, /^#[0-9a-f]{2}ffffff$/);
	assert.equal(dark.HL_GLASS.toolbarBg, '#06ffffff');
	assert.equal(light.HL.toolbarBg, '#f0f0f0');
	assert.equal(light.HL_GLASS.toolbarBg, '#f0f0f0');
	assert.match(dark.HL_NESTED.glass.layer2, /^#[0-9a-f]{2}ffffff$/);
	assert.match(light.HL_GLASS.layer1, /^#[0-9a-f]{8}$/);
	assert.notEqual(light.HL.layer0, dark.HL.layer0);
});

test('paletteFromSystem derives the ladder and accent from the desktop theme', () => {
	const p = paletteFromSystem('dark', {
		background: '#262624',
		foreground: '#c3c0b6',
		primary: '#d97757',
		'muted-foreground': '#97968c',
		destructive: '#ee6b5f',
		green: '#66b878'
	});
	assert.equal(p.HL.accent, '#d97757');
	assert.equal(p.HL.fg, '#c3c0b6');
	assert.equal(p.HL.muted, '#97968c');
	assert.equal(p.HL.toneDanger, '#ee6b5f');
	assert.equal(p.HL.toneSuccess, '#66b878');
	for (const value of [p.HL.layer0, p.HL.layer1, p.HL.layer2, p.HL.layer3muted, p.HL.layer3, p.HL.layer3hover, p.HL.tabActiveBg, p.HL.toolbarBg]) {
		assert.match(value, /^#[0-9a-f]{6}$/)
	}
	assert.equal(p.scheme, 'dark');
	assert.match(p.HL_GLASS.layer2, /^#[0-9a-f]{8}$/)
	const light = paletteFromSystem('light', { background: '#f5f3f0', foreground: '#1a1817', primary: '#2563eb' });
	assert.equal(light.HL.accent, '#2563eb');
	assert.equal(light.scheme, 'light');
	assert.notEqual(light.HL.layer0, p.HL.layer0);
	const luma = (hex) => {
		const n = hex.replace('#', '');
		return 0.2126 * parseInt(n.slice(0, 2), 16) + 0.7152 * parseInt(n.slice(2, 4), 16) + 0.0722 * parseInt(n.slice(4, 6), 16);
	};
	const ladder = [light.HL.layer0, light.HL.layer1, light.HL.layer2, light.HL.layer3muted, light.HL.layer3, light.HL.tabActiveBg];
	for (let i = 1; i < ladder.length; i++) assert.ok(luma(ladder[i]) > luma(ladder[i - 1]), `light system ladder climbs at ${ladder[i]}`);
	assert.ok(luma(light.HL.toolbarBg) > luma(light.HL.layer0));
	assert.ok(luma(light.HL.toolbarBg) < luma(light.HL.layer2));
});

test('wallpaper options resolve bundled assets and the desktop background', () => {
	assert.equal(WALLPAPER_OPTIONS[0].id, 'black');
	assert.match(wallpaperSource('black'), /solid-black\.png$/);
	assert.match(wallpaperSource('black', null, 'light'), /solid-light\.png$/);
	assert.match(wallpaperSource('mountain', null, 'light'), /mountain-dusk\.jpg$/);
	assert.match(wallpaperSource('turtle'), /turtle-logo\.png$/);
	assert.match(wallpaperSource('osaka'), /osaka-jade\.png$/);
	assert.equal(wallpaperSource('system', 'file:///tmp/os-bg.png'), 'file:///tmp/os-bg.png');
	assert.match(wallpaperSource('system', null), /solid-black\.png$/)
	assert.match(wallpaperSource('system', null, 'light'), /solid-light\.png$/)
	assert.match(wallpaperSource('unknown'), /solid-black\.png$/)
	assert.equal(WALLPAPER_OPTIONS[0].label, 'Solid');
});

test('sanitizeCssVars keeps only valid custom-property overrides', () => {
	const clean = sanitizeCssVars({
		'--hl-accent': '#ff8800',
		'--hl-fg': 42,
		'bad-key': 'red',
		'--hl-empty': '',
		'--hl-object': { nested: true },
		'--hl-long': 'x'.repeat(200)
	});
	assert.deepEqual(clean, { '--hl-accent': '#ff8800', '--hl-fg': '42' });
	assert.deepEqual(sanitizeCssVars(null), {});
	assert.deepEqual(sanitizeCssVars(['--hl-accent']), {});
});

test('applyHorizonCssVars writes palette overrides into theme tokens', () => {
	applyHorizonCssVars({ '--hl-accent': '#00ffaa', 'not-a-var': 'red' });
	assert.equal(getThemeToken('--hl-accent'), '#00ffaa');
	assert.equal(getThemeToken('not-a-var'), undefined);
});

test('web host publishes CSS-order palette tokens to the DOM root', () => {
	const props = new Map();
	const style = {
		setProperty: (key, value) => props.set(key, String(value)),
		removeProperty: (key) => props.delete(key),
		getPropertyValue: (key) => props.get(key) ?? ''
	};
	const previous = globalThis.document;
	globalThis.document = { documentElement: { style } };
	try {
		resetThemeTokens();
		const vars = paletteVars(horizonDuskPalette());
		assert.equal(vars['--hl-glass-border-subtle'], '#ece7e21c');
		assert.equal(vars['--hl-accent'], STATIC_HL.accent);

		applyHorizonPalette(horizonDuskPalette());
		assert.equal(style.getPropertyValue('--hl-glass-border-subtle'), '#ece7e21c');
		assert.equal(style.getPropertyValue('--hl-accent'), STATIC_HL.accent);

		applyHorizonCssVars({ '--hl-accent': '#00ffaa' });
		assert.equal(style.getPropertyValue('--hl-accent'), '#00ffaa');
		resetThemeTokens();
		assert.equal(style.getPropertyValue('--hl-accent'), '');
	} finally {
		if (previous === undefined) delete globalThis.document;
		else globalThis.document = previous;
		resetThemeTokens();
	}
});
