// Shortcut recording + catalog override smoke: `bun src/lib/shortcut-chords.smoke.ts`
import { buildLayoutActionCatalog } from './actions/catalog.ts';
import { buildDemoShellActionCatalog } from './actions/shellCatalog.ts';
import { chordId, chordKeyFromEvent, matchShortcutKey } from './shortcuts/index.ts';
import { getNormalizedModifier, resolveModifier } from './shortcuts/mod.ts';

const cases: [code: string, key: string, expected: string | null][] = [
	['KeyT', '†', 't'],
	['Digit1', '!', '1'],
	['BracketRight', '}', ']'],
	['Equal', '+', '='],
	['ArrowLeft', 'ArrowLeft', 'ArrowLeft'],
	['ShiftLeft', 'Shift', null]
];
for (const [code, key, expected] of cases) {
	const event = { code, key } as KeyboardEvent;
	const recorded = chordKeyFromEvent(event);
	if (recorded !== expected) throw new Error(`${code}: expected ${expected}, got ${recorded}`);
	if (recorded && !matchShortcutKey(event, recorded)) {
		throw new Error(`${code}: recorded key does not match its own event`);
	}
}

if (chordId({ modifier: 'mod', key: '+' }) !== chordId({ modifier: 'mod', key: '=' })) {
	throw new Error('chordId: + and = share a physical key');
}

const find = (chords: Parameters<typeof buildLayoutActionCatalog>[0]['chords']) =>
	buildLayoutActionCatalog({ resolveLayout: () => null, chords }).find(
		(action) => action.id === 'tab.close'
	)!;
if (!find({}).altChords?.length) throw new Error('default aliases should be kept');
const unbound = find({ 'tab.close': null });
if (unbound.chord || unbound.altChords) throw new Error('unbind should drop aliases too');

// Off Apple platforms ctrl and mod are one key.
Object.defineProperty(globalThis, 'navigator', {
	value: { platform: 'Linux' },
	configurable: true
});
const press = (init: Partial<KeyboardEvent>) =>
	getNormalizedModifier({
		metaKey: false,
		ctrlKey: true,
		altKey: false,
		shiftKey: false,
		...init
	} as KeyboardEvent);
for (const [init, chordModifier] of [
	[{}, 'ctrl'],
	[{ altKey: true }, 'ctrl+alt'],
	[{ shiftKey: true }, 'ctrl+shift'],
	[{ altKey: true, shiftKey: true }, 'ctrl+alt+shift']
] as const) {
	if (press(init) !== resolveModifier(chordModifier)) throw new Error(`linux: ${chordModifier}`);
}

// No two default layout chords may share a key press.
for (const platform of ['Linux', 'MacIntel']) {
	Object.defineProperty(globalThis, 'navigator', { value: { platform }, configurable: true });
	const noop = () => {};
	const layoutDefaults = buildLayoutActionCatalog({
		resolveLayout: () => null,
		onNewTab: noop,
		onNewGroup: noop
	});
	const focusRight = layoutDefaults.find((action) => action.id === 'pane.focusRight');
	if (focusRight?.chord?.modifier !== 'mod' || focusRight.chord.key !== 'ArrowRight') {
		throw new Error(`${platform}: pane.focusRight should default to mod+ArrowRight`);
	}
	const defaults = [
		...layoutDefaults,
		...buildDemoShellActionCatalog({
			onToggleExplorer: noop,
			onToggleSidebar: noop,
			onToggleCommandPalette: noop,
			onToggleThemePalette: noop,
			onOpenSettings: noop,
			onBrowserZoom: noop
		})
	];
	const seen = new Map<string, string>();
	for (const action of defaults) {
		for (const chord of [action.chord, ...(action.altChords ?? [])]) {
			if (!chord) continue;
			const id = chordId(chord);
			if (seen.has(id)) throw new Error(`${platform}: ${id} on ${seen.get(id)} and ${action.id}`);
			seen.set(id, action.id);
		}
	}
}

console.log('shortcut-chords smoke ok');
