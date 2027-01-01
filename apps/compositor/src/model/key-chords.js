// Shortcut chords are named by the physical key, not by the character the
// modifiers produce in `event.key`: macOS Option+X delivers key "≈".
// QML's normalizeQtKey already names chord keys by key code, so its events
// carry the resolved key in `code` and fall through to `ev.key` here.

const CODE_KEYS = {
	Comma: ',',
	Period: '.',
	Slash: '/',
	BracketLeft: '[',
	BracketRight: ']',
	Backslash: '\\',
	Space: ' ',
	Escape: 'Escape',
	Tab: 'Tab',
	Enter: 'Enter',
	ArrowLeft: 'ArrowLeft',
	ArrowRight: 'ArrowRight',
	ArrowUp: 'ArrowUp',
	ArrowDown: 'ArrowDown'
};

export function shortcutKey(ev) {
	const code = ev?.code;
	if (typeof code === 'string') {
		if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
		if (/^Digit[0-9]$/.test(code)) return code.slice(5);
		if (code in CODE_KEYS) return CODE_KEYS[code];
	}
	return ev?.key;
}
