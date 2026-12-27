/**
 * Merge prop objects for bits-ui-style `{#snippet child({ props })}` spreads.
 * Chains event handlers; last non-event key wins.
 */
export function mergeProps(...parts) {
	const out = {};
	for (const part of parts) {
		if (!part) continue;
		for (const [key, value] of Object.entries(part)) {
			if (
				key.startsWith('on') &&
				typeof value === 'function' &&
				typeof out[key] === 'function'
			) {
				const prev = out[key];
				out[key] = (event) => {
					prev(event);
					value(event);
				};
			} else {
				out[key] = value;
			}
		}
		// Attachments, which props carry under symbols.
		for (const key of Object.getOwnPropertySymbols(part)) out[key] = part[key];
	}
	return out;
}