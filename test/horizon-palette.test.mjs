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
	paletteFromSystem,
	paletteVars,
	wallpaperSource,
	WALLPAPER_OPTIONS,
	sanitizeCssVars,
	applyHorizonCssVars
} from '../examples/horizon/palette.js';
import { getThemeToken } from '../src/css-vars.js';
import { HL as STATIC_HL, HL_GLASS as STATIC_GLASS, HL_NESTED as STATIC_NESTED } from '../examples/horizon/tokens.js';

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
	for (const value of [p.HL.layer0, p.HL.layer1, p.HL.layer2, p.HL.layer3muted, p.HL.layer3, p.HL.layer3hover, p.HL.tabActiveBg]) {
		assert.match(value, /^#[0-9a-f]{6}$/)
	}
	assert.equal(p.scheme, 'dark');
	assert.match(p.HL_GLASS.layer2, /^#[0-9a-f]{8}$/)
	const light = paletteFromSystem('light', { background: '#f5f3f0', foreground: '#1a1817', primary: '#2563eb' });
	assert.equal(light.HL.accent, '#2563eb');
	assert.equal(light.scheme, 'light');
	assert.notEqual(light.HL.layer0, p.HL.layer0);
});

test('wallpaper options resolve bundled assets and the desktop background', () => {
	assert.equal(WALLPAPER_OPTIONS[0].id, 'mountain');
	assert.match(wallpaperSource('turtle'), /turtle-logo\.png$/);
	assert.match(wallpaperSource('osaka'), /osaka-jade\.png$/);
	assert.equal(wallpaperSource('system', 'file:///tmp/os-bg.png'), 'file:///tmp/os-bg.png');
	assert.match(wallpaperSource('system', null), /mountain-dusk\.jpg$/)
	assert.match(wallpaperSource('unknown'), /mountain-dusk\.jpg$/)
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
