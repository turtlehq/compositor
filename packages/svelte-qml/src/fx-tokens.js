/**
 * Visual-effect tokens for QML (MultiEffect), next to the CSS values they imitate.
 * Box shadows follow Tailwind CSS v3 default theme (tailwindcss.com docs).
 * On Web, Tailwind itself applies the classes: an inline style would beat
 * `hover:`, and drop what other classes add to the same property (`ring-*`, `saturate-*`).
 */
import { getDevicePixelRatio } from './layout.js';

/** @typedef {'none'|'sm'|''|'md'|'lg'|'xl'|'2xl'} ShadowKey */

/** Canonical Tailwind box-shadow values (Web `box-shadow`). */
export const TAILWIND_BOX_SHADOW = {
	none: '0 0 #0000',
	sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
	'': '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
	md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
	lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
	xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
	'2xl': '0 25px 50px -12px rgb(0 0 0 / 0.25)',
};

/**
 * Qt Quick Effects MultiEffect shadow tuning (single-layer approximation of TAILWIND_BOX_SHADOW).
 * shadowBlur is 0–1; offsets are logical px with autoPaddingEnabled.
 */
export const MULTI_EFFECT_SHADOW = {
	none: { shadowEnabled: false },
	sm: { shadowEnabled: true, shadowBlur: 0.22, shadowVerticalOffset: 1, shadowOpacity: 0.06, shadowColor: '#000000' },
	'': { shadowEnabled: true, shadowBlur: 0.38, shadowVerticalOffset: 2, shadowOpacity: 0.11, shadowColor: '#000000' },
	md: { shadowEnabled: true, shadowBlur: 0.48, shadowVerticalOffset: 4, shadowOpacity: 0.11, shadowColor: '#000000' },
	lg: { shadowEnabled: true, shadowBlur: 0.68, shadowVerticalOffset: 8, shadowOpacity: 0.11, shadowColor: '#000000' },
	xl: { shadowEnabled: true, shadowBlur: 0.88, shadowVerticalOffset: 12, shadowOpacity: 0.11, shadowColor: '#000000' },
	'2xl': { shadowEnabled: true, shadowBlur: 1.0, shadowVerticalOffset: 14, shadowOpacity: 0.25, shadowColor: '#000000' },
};

// Tailwind `filter: blur()` / `backdrop-filter: blur()` Gaussian sigmas (logical CSS px).
export const BLUR_SIGMA = {
	none: 0,
	sm: 4,
	'': 8,
	md: 12,
	lg: 16,
	xl: 24,
	'2xl': 40,
	'3xl': 64,
};

/**
 * @param {number} sigmaPx CSS blur sigma (logical px)
 * @param {number} [dpr]
 */
export function blurForCssSigma(sigmaPx, dpr = getDevicePixelRatio()) {
	if (!sigmaPx || sigmaPx <= 0) return null;
	const diameter = sigmaPx * 6 * Math.max(1, dpr);
	if (diameter <= 32) {
		return { blur: Number((diameter / 32).toFixed(3)), blurMax: 32 };
	}
	if (diameter <= 64) {
		return { blur: Number((diameter / 64).toFixed(3)), blurMax: 64 };
	}
	return {
		blur: 1.0,
		blurMax: 64,
		blurMultiplier: Number(Math.min(1.0, (diameter - 64) / 64).toFixed(3)),
	};
}
