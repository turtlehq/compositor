import { resolveModifier } from './mod.ts';
import type { ShortcutChord } from './types.ts';

const NAMED_KEY_CODES: Record<string, string> = {
	' ': 'Space',
	',': 'Comma',
	'.': 'Period',
	'\\': 'Backslash',
	'/': 'Slash',
	'=': 'Equal',
	'+': 'Equal',
	'-': 'Minus',
	"'": 'Quote',
	'"': 'Quote',
	'[': 'BracketLeft',
	']': 'BracketRight',
	';': 'Semicolon',
	'`': 'Backquote',
	...Object.fromEntries(Array.from({ length: 10 }, (_, n) => [String(n), `Digit${n}`])),
	Enter: 'Enter'
};

/** Physical code → chord key; the first (unshifted) spelling of a code wins. */
const KEY_BY_CODE = new Map<string, string>();
for (const [key, code] of Object.entries(NAMED_KEY_CODES)) {
	if (!KEY_BY_CODE.has(code)) KEY_BY_CODE.set(code, key);
}

/**
 * The chord key for a keyboard event, or null for a lone modifier. Uses the
 * physical key so Shift/Option do not change it (⌥T records `t`, not `†`).
 */
export function chordKeyFromEvent(event: KeyboardEvent): string | null {
	const { key, code } = event;
	if (['Control', 'Meta', 'Alt', 'Shift', 'CapsLock'].includes(key)) return null;
	if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
	return KEY_BY_CODE.get(code) ?? (key.length === 1 ? key.toLowerCase() : key);
}

/** Identity of a chord: equal ids are triggered by the same key press. */
export function chordId(chord: ShortcutChord): string {
	const key = chord.key.length === 1 ? chord.key.toLowerCase() : chord.key;
	return `${resolveModifier(chord.modifier) ?? ''}|${NAMED_KEY_CODES[key] ?? key}`;
}

/**
 * Match a chord key against a keyboard event, preferring physical key codes so
 * layout-independent shortcuts work across keyboard layouts.
 */
export function matchShortcutKey(event: KeyboardEvent, key: string): boolean {
	if (key.length === 1 && /[a-zA-Z]/.test(key)) {
		return event.code === `Key${key.toUpperCase()}`;
	}
	const code = NAMED_KEY_CODES[key];
	if (code) {
		if (event.code === code) return true;
		if (key === '.' && event.code === 'NumpadDecimal') return true;
		if (key === ',' && event.code === 'NumpadComma') return true;
		if ((key === '=' || key === '+') && event.code === 'NumpadAdd') return true;
		if (key === '-' && event.code === 'NumpadSubtract') return true;
		return event.key === key;
	}
	return event.key === key;
}
