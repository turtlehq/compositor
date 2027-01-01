import test from 'node:test';
import assert from 'node:assert/strict';

import { toArbitraryAlphaClass, toColorMixClass, toWebClasses } from '../src/web-classes.js';

test('web-classes: var opacity modifier lowers to color-mix for Tailwind', () => {
	assert.equal(
		toWebClasses('bg-[var(--hl-popover)]/82 border-[var(--hl-frame)]/35'),
		'bg-[color-mix(in_srgb,var(--hl-popover)_82%,transparent)] border-[color-mix(in_srgb,var(--hl-frame)_35%,transparent)]'
	);
});

test('web-classes: variants and grouped variants keep their prefix', () => {
	assert.equal(
		toWebClasses('hover:border-[var(--hl-tone-danger)]/55 group-hover:bg-[var(--hl-fg)]/75'),
		'hover:border-[color-mix(in_srgb,var(--hl-tone-danger)_55%,transparent)] group-hover:bg-[color-mix(in_srgb,var(--hl-fg)_75%,transparent)]'
	);
});

test('web-classes: leaves non-opacity and plain var classes alone', () => {
	assert.equal(
		toWebClasses('border-[#5e5854]/40 bg-[var(--hl-frame)] text-[var(--hl-fg)]'),
		'border-[#5e5854]/40 bg-[var(--hl-frame)] text-[var(--hl-fg)]'
	);
});

test('web-classes: safe-area expansion composes with opacity lowering', () => {
	assert.equal(
		toWebClasses('pt-safe bg-[var(--hl-x)]/10'),
		'pt-[env(safe-area-inset-top)] bg-[color-mix(in_srgb,var(--hl-x)_10%,transparent)]'
	);
});

test('web-classes: toColorMixClass ignores tokens without a var opacity slash', () => {
	assert.equal(toColorMixClass('px-2'), 'px-2');
	assert.equal(toColorMixClass('bg-[var(--hl-popover)]'), 'bg-[var(--hl-popover)]');
});

test('web-classes: named colour opacity off the Tailwind 5% scale lowers to arbitrary alpha', () => {
	assert.equal(
		toWebClasses('bg-popover/76 hover:bg-popover/72 text-foreground/76 border-border/12'),
		'bg-popover/[0.76] hover:bg-popover/[0.72] text-foreground/[0.76] border-border/[0.12]'
	);
	assert.equal(toArbitraryAlphaClass('bg-popover/75'), 'bg-popover/75');
	assert.equal(toArbitraryAlphaClass('bg-popover/[0.76]'), 'bg-popover/[0.76]');
});

test('web-classes: named opacity rewrite leaves font-size / line-height classes alone', () => {
	assert.equal(toWebClasses('text-sm/6 text-2xl/8 text-xs/5'), 'text-sm/6 text-2xl/8 text-xs/5');
});

test('web-classes: pixel and dual-edge masks lower to CSS mask-image gradients', () => {
	const left = toWebClasses('overflow-hidden mask-l-from-[58px]');
	assert.match(left, /\[mask-image:linear-gradient\(to_right,transparent_0px,rgba\(0,0,0,0\.14\)_24px,rgba\(0,0,0,0\.62\)_42px,black_58px,black_100%\)\]/);
	assert.match(left, /\[-webkit-mask-image:linear-gradient\(to_right,/);

	const right = toWebClasses('mask-r-from-[58px]');
	assert.match(right, /black_0%,black_calc\(100%-58px\),rgba\(0,0,0,0\.62\)_calc\(100%-42px\),rgba\(0,0,0,0\.14\)_calc\(100%-24px\),transparent_100%/);

	const both = toWebClasses('mask-l-from-[58px] mask-r-from-[58px]');
	assert.match(both, /transparent_0px.*black_58px,black_calc\(100%-58px\).*transparent_100%/);

	assert.equal(toWebClasses('mask-none flex'), 'flex');
});
