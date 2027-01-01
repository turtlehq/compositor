// Tailwind's spacing scale: `4` is 16 pixels, `px` is 1, `[13px]` is 13.

export function parseArbitraryNumber(raw) {
	const m = /^\[(-?\d+(?:\.\d+)?)(?:px)?\]$/.exec(raw);
	return m ? Number(m[1]) : null;
}

export function parseSpacing(raw, neg = false) {
	const sign = neg ? -1 : 1;
	if (raw === 'px') return sign * 1;
	const arb = parseArbitraryNumber(raw);
	if (arb !== null) return sign * arb;
	if (/^\d+(?:\.\d+)?$/.test(raw)) return sign * Number(raw) * 4;
	return null;
}
