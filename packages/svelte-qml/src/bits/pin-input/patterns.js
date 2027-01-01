export const REGEXP_ONLY_DIGITS = '^\\d+$';
export const REGEXP_ONLY_CHARS = '^[a-zA-Z]+$';
export const REGEXP_ONLY_DIGITS_AND_CHARS = '^[a-zA-Z0-9]+$';

/** Whether `text` is allowed. Empty is always allowed, so a field can be cleared. */
export function matchesPattern(pattern, text) {
	if (!text) return true;
	if (!pattern) return true;
	const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
	return regex.test(text);
}
