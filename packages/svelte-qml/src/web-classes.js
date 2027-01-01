// Browser-only class rewrites on top of the QML-compatible source classes.
//
// Tailwind 3 does not apply the `/NN` opacity modifier to an arbitrary value
// that is a CSS variable (`bg-[var(--x)]/82`). CSS does with color-mix(), and
// QML's tw.js already parses the slash form, so keep source classes unchanged
// and rewrite them at render time for the browser.
//
// Tailwind's named colour opacity only accepts its 5%-step scale. QML accepts
// any percentage (`bg-popover/76`), so lower those to Tailwind's arbitrary
// opacity syntax (`bg-popover/[0.76]`).
import { toWebClasses as toSafeAreaClasses } from './safe-area.js';

const COLOR_UTIL = '(?:bg|border(?:-[xytrbl])?|text|outline|ring|divide|decoration|fill|stroke|caret|accent|shadow|from|via|to|placeholder)';
const VAR_ALPHA = new RegExp(`^((?:.*:)?${COLOR_UTIL}-)\\[var\\((--[a-z0-9_-]+)\\)\\]\\/(\\d+)$`, 'i');
const NAMED_ALPHA = new RegExp(`^((?:.*:)?${COLOR_UTIL}-)([a-z][a-z0-9-]*)\\/(\\d+)$`, 'i');
const FONT_SIZE = /^(?:xs|sm|base|lg|xl|[2-9]xl)$/i;

export function toColorMixClass(token) {
	const m = VAR_ALPHA.exec(token);
	if (!m) return token;
	return `${m[1]}[color-mix(in_srgb,var(${m[2]})_${m[3]}%,transparent)]`;
}

export function toArbitraryAlphaClass(token) {
	const m = NAMED_ALPHA.exec(token);
	if (!m) return token;
	const percent = Number(m[3]);
	if (!Number.isFinite(percent) || percent > 100 || percent % 5 === 0) return token;
	// `text-sm/6` is font-size / line-height, not a colour opacity.
	if (/text-$/i.test(m[1]) && FONT_SIZE.test(m[2])) return token;
	const alpha = Number((percent / 100).toFixed(2));
	return `${m[1]}${m[2]}/[${alpha}]`;
}

/** The same classes for a browser, safe areas expanded and var opacity lowered. */
const TAILWIND_OPACITY = new Set([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]);
const TAILWIND_DURATION = new Set([0, 75, 100, 150, 200, 300, 500, 700, 1000]);

/** QML's tw.js accepts `zoom-[0.9]`; Tailwind spells the same transform `scale-[0.9]`. */
function toWebMotionClass(token) {
	const zoom = /^((?:.*:)?)zoom-\[(\d*\.?\d+)\]$/.exec(token);
	if (zoom) return `${zoom[1]}scale-[${zoom[2]}]`;
	const op = /^((?:.*:)?)opacity-(\d{1,3})$/.exec(token);
	if (op) {
		const percent = Number(op[2]);
		if (percent >= 0 && percent <= 100 && !TAILWIND_OPACITY.has(percent)) {
			return `${op[1]}opacity-[${Number((percent / 100).toFixed(2))}]`;
		}
	}
	const dur = /^((?:.*:)?)duration-(\d+)$/.exec(token);
	if (dur) {
		const ms = Number(dur[2]);
		if (!TAILWIND_DURATION.has(ms)) return `${dur[1]}duration-[${ms}ms]`;
	}
	return token;
}

export function toWebClasses(classes) {
	if (!classes) return classes;
	return toSafeAreaClasses(classes)
		.split(/\s+/)
		.map(toWebMotionClass)
		.map(toColorMixClass)
		.map(toArbitraryAlphaClass)
		.join(' ');
}
