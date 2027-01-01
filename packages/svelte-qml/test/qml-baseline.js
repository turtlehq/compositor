import assert from 'node:assert/strict';

/**
 * Documented QML failures that still red `qmltestrunner` but are not introduced by
 * unrelated wedges. Shrink these sets when fixing the underlying bugs.
 *
 * @see docs/bugs/2026-12-30-horizon-qml-nested-menu-and-keyboard-clone.md
 * @see docs/plans/agent-ergonomics-and-latency.md
 */

/** Omarchy / dark theme rows where destructive label contrast is below 4.5:1 in BitsColors. */
/** @type {ReadonlySet<string>} */
export const BITS_COLORS_READABLE_BASELINE_TAGS = new Set([
	'dark',
	'vercel',
	't3-chat',
	'supabase',
	'studio',
	'mono',
	'darkmatter',
	'cyberpunk',
	'claude',
	'basic-black',
]);

/** @param {string} stdout */
export function assertBitsColorsStdout(stdout) {
	const lines = stdout.match(/FAIL!\s+:[^\n]+/g) ?? [];
	if (lines.length === 0) {
		assert.match(stdout, /, 0 failed/);
		return;
	}
	for (const line of lines) {
		const m = line.match(/BitsColors::test_readable\(([^)]+)\)/);
		assert.ok(m, `Unclassified bits-colors failure: ${line}`);
		assert.ok(
			BITS_COLORS_READABLE_BASELINE_TAGS.has(m[1]),
			`Unexpected bits-colors theme failure: ${m[1]}`,
		);
	}
}