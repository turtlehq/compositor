import test from 'node:test';
import assert from 'node:assert/strict';

import {
	getThemeTokens,
	registerVarSubscriber,
	resetThemeTokens,
	resolveCssValue,
	resolveVar,
	setThemeTokens,
	TURTLE_THEME_DEFAULTS
} from '../src/css-vars.js';
import { parseDeclarations, parseStylesheet, selectorSpecificity } from '../src/style-parser.js';

test('css-vars: 3-level inheritance, var(--missing, fallback), and canonical defaults', () => {
	resetThemeTokens();
	const root = { parent: null, cssVars: { '--accent': '#22d3ee', '--pad': '16px' } };
	const mid = { parent: root, cssVars: { '--accent': '#f43f5e' } };
	const leaf = { parent: mid, cssVars: {} };

	// Mid overrides root
	assert.equal(resolveVar(leaf, '--accent'), '#f43f5e');
	// Inherited from root
	assert.equal(resolveVar(leaf, '--pad'), '16px');
	// Falls through to TURTLE_THEME_DEFAULTS
	assert.equal(resolveVar(leaf, '--color-surface'), TURTLE_THEME_DEFAULTS['--color-surface']);
	// Missing var uses fallback
	assert.equal(resolveCssValue(leaf, 'var(--unknown, #123456)'), '#123456');
	// Nested var fallback
	assert.equal(resolveCssValue(leaf, 'var(--missing, var(--accent))'), '#f43f5e');
});

test('css-vars: setThemeTokens coalesces multiple token updates into one microtask flush', async () => {
	resetThemeTokens();
	const a = { id: 'a' };
	const b = { id: 'b' };
	let aFlushes = 0;
	let bFlushes = 0;

	registerVarSubscriber(a, new Set(['--color-primary', '--color-accent']), () => aFlushes++);
	registerVarSubscriber(b, new Set(['--radius-window']), () => bFlushes++);

	// Two synchronous token changes affecting `a` should coalesce into ONE flush
	setThemeTokens({ '--color-primary': '#10b981' });
	setThemeTokens({ '--color-accent': '#34d399' });
	assert.equal(aFlushes, 0);

	await Promise.resolve();
	assert.equal(aFlushes, 1);
	assert.equal(bFlushes, 0);
	assert.equal(getThemeTokens()['--color-primary'], '#10b981');

	resetThemeTokens();
});

test('style-parser: scoped <style>, @media, specificity, --* vars, hasPaint, and warnings', () => {
	const css = `
		/* Layout-only container */
		.stack.svelte-abc {
			display: flex;
			flex-direction: column;
			gap: 12px;
			padding: 8px 16px;
		}
		.card.svelte-abc:hover {
			--accent: #3b82f6;
			background-color: var(--accent);
			border-radius: 12px;
			float: left;
		}
		@media (min-width: 768px) and (prefers-color-scheme: dark) {
			.card.svelte-abc {
				width: 50%;
				opacity: 0.9;
			}
		}
	`;

	const { rules, warnings } = parseStylesheet(css);
	assert.equal(rules.length, 3);
	assert.equal(warnings.length, 1);
	assert.match(warnings[0], /float/);

	// Layout-only rule -> hasPaint === false (eligible for QML Item lowering!)
	const stack = rules[0];
	assert.equal(stack.style.hasPaint, false);
	assert.equal(stack.style.layout.display, 'flex');
	assert.equal(stack.style.layout.flexDirection, 'column');
	assert.equal(stack.style.layout.gap, 12);
	assert.equal(stack.style.layout.paddingTop, 8);
	assert.equal(stack.style.layout.paddingRight, 16);

	// Painted hover card -> hasPaint === true + var declaration
	const hoverCard = rules[1];
	assert.equal(hoverCard.style.hasPaint, true);
	assert.equal(hoverCard.style.vars['--accent'], '#3b82f6');
	assert.equal(hoverCard.style.qml.color, 'var(--accent)');
	assert.equal(hoverCard.style.qml.radius, 12);
	assert.ok(hoverCard.specificity > stack.specificity);

	// @media rule
	const mediaCard = rules[2];
	assert.deepEqual(mediaCard.media, { minWidth: 768, prefersColorScheme: 'dark' });
	assert.deepEqual(mediaCard.style.layout.width, { pct: 0.5 });
	assert.equal(mediaCard.style.qml.opacity, 0.9);

	// Specificity ordering: #id > .cls:hover > .cls > tag
	assert.ok(selectorSpecificity('#hero') > selectorSpecificity('.card:hover'));
	assert.ok(selectorSpecificity('.card:hover') > selectorSpecificity('.card'));
	assert.ok(selectorSpecificity('.card') > selectorSpecificity('box'));

	// Inline declarations with border shorthand
	const inline = parseDeclarations('border: 2px solid #27272a; margin: 4px;');
	assert.equal(inline.qml['border.width'], 2);
	assert.equal(inline.qml['border.color'], '#27272a');
	assert.equal(inline.layout.marginTop, 4);
	assert.equal(inline.hasPaint, true);
});
