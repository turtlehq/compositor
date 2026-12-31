import type { ActionDef, LayoutActionOptions } from './types.ts';
import type { ShortcutChord } from '../shortcuts/types.ts';
import { isMacPlatform } from '../shortcuts/mod.ts';
import { PANE_KEYBOARD_NUDGE_STEP } from '../operations.ts';

/** Filter an action list to those that declare at least one chord. */
export function chordedActions(actions: ActionDef[]): ActionDef[] {
	return actions.filter((action) => action.chord ?? action.altChords?.length);
}

/**
 * The built-in layout action catalog: tab navigation/reordering, pane splits,
 * framing (maximize), and optional host hooks (new tab, settings, palette,
 * theme). Every layout action resolves its target lazily through
 * `options.resolveLayout`, so a single catalog can drive whichever pane is
 * active at invocation time.
 *
 * Default chords follow the turtleOS / Omarchy Hyprland bindings with Super → Ctrl,
 * except pane focus, which stays on Super+arrow (`mod` on macOS, Ctrl elsewhere).
 */
export function buildLayoutActionCatalog(options: LayoutActionOptions): ActionDef[] {
	const { resolveLayout, onNewTab, onNewGroup, onOpenSettings, onCommandPalette, onToggleThemePalette } =
		options;
	const overrides = options.chords;
	const actions: ActionDef[] = [];

	const layout = () => resolveLayout();

	/**
	 * Resolve an action's effective chord, honouring overrides (null = unbind).
	 * The override is read unconditionally so reactive callers re-derive when a
	 * previously-absent override key is added.
	 */
	const chord = (id: string, fallback: ShortcutChord): ShortcutChord | undefined => {
		const override = overrides ? overrides[id] : undefined;
		if (overrides && Object.prototype.hasOwnProperty.call(overrides, id)) {
			return override ?? undefined;
		}
		return fallback;
	};

	/** Aliases belong to the default binding: any override (or unbind) drops them. */
	const alts = (id: string, fallback?: ShortcutChord[]): ShortcutChord[] | undefined =>
		overrides && Object.prototype.hasOwnProperty.call(overrides, id) ? undefined : fallback;

	// Tab switching stays on ⌘ (Super); off macOS `mod` already is Ctrl.
	const macCtrlAlias = (key: string): ShortcutChord[] | undefined =>
		isMacPlatform() ? [{ modifier: 'ctrl', key }] : undefined;

	const push = (action: ActionDef | null) => {
		if (action) actions.push(action);
	};

	push({
		id: 'tab.close',
		label: 'Close tab',
		category: 'tab',
		chord: chord('tab.close', { modifier: 'mod', key: 'x' }),
		altChords: alts('tab.close', [{ modifier: 'alt', key: 'x' }]),
		allowInContent: true,
		keywords: ['close', 'kill'],
		run: () => layout()?.closeActiveTab()
	});

	push({
		id: 'tab.next',
		label: 'Next tab',
		category: 'tab',
		chord: chord('tab.next', { modifier: 'mod', key: '.' }),
		altChords: alts('tab.next', macCtrlAlias('.')),
		allowInContent: true,
		run: () => layout()?.selectAdjacentTab(1)
	});

	push({
		id: 'tab.prev',
		label: 'Previous tab',
		category: 'tab',
		chord: chord('tab.prev', { modifier: 'mod', key: ',' }),
		altChords: alts('tab.prev', macCtrlAlias(',')),
		allowInContent: true,
		run: () => layout()?.selectAdjacentTab(-1)
	});

	push({
		id: 'tab.moveRight',
		label: 'Move tab right',
		category: 'tab',
		chord: chord('tab.moveRight', { modifier: 'alt', key: '.' }),
		allowInContent: true,
		keywords: ['reorder', 'shift'],
		run: () => layout()?.moveActiveTab(1)
	});

	push({
		id: 'tab.moveLeft',
		label: 'Move tab left',
		category: 'tab',
		chord: chord('tab.moveLeft', { modifier: 'alt', key: ',' }),
		allowInContent: true,
		keywords: ['reorder', 'shift'],
		run: () => layout()?.moveActiveTab(-1)
	});

	push({
		id: 'tab.appendPane',
		label: 'New pane right',
		category: 'tab',
		chord: chord('tab.appendPane', { modifier: 'mod+alt', key: '/' }),
		allowInContent: true,
		keywords: ['split', 'pane', 'blank', 'right', 'horizontal'],
		run: () => layout()?.appendActivePane()
	});

	push(
		onNewTab
			? {
					id: 'tab.new',
					label: 'New tab',
					category: 'tab',
					chord: chord('tab.new', { modifier: 'alt', key: ' ' }),
					altChords: alts('tab.new', [{ modifier: 'mod+shift', key: ' ' }, { modifier: 'ctrl', key: 't' }]),
					allowInContent: true,
					keywords: ['blank', 'empty', 'pane', 'tab'],
					run: () => onNewTab()
				}
			: null
	);

	push(
		onNewGroup
			? {
					id: 'tab.newGroup',
					label: 'New grouped tab',
					category: 'tab',
					chord: chord('tab.newGroup', { modifier: 'mod', key: 'm' }),
					allowInContent: true,
					keywords: ['group', 'grouped', 'tabs', 'container', 'nest'],
					run: () => onNewGroup()
				}
			: null
	);

	push({
		id: 'pane.toggleGroup',
		label: 'Toggle pane grouping',
		category: 'layout',
		chord: chord('pane.toggleGroup', { modifier: 'mod', key: 'g' }),
		allowInContent: true,
		keywords: ['group', 'ungroup', 'tab bar'],
		run: () => layout()?.toggleActivePaneGroup()
	});

	push({
		id: 'pane.leaveGroup',
		label: 'Leave pane group',
		category: 'layout',
		chord: chord('pane.leaveGroup', { modifier: 'mod+alt', key: 'g' }),
		allowInContent: true,
		keywords: ['group', 'split', 'extract'],
		run: () => layout()?.leaveActivePaneGroup()
	});

	push({
		id: 'layout.splitRight',
		label: 'Split right',
		category: 'layout',
		chord: chord('layout.splitRight', { modifier: 'mod', key: '\\' }),
		allowInContent: true,
		keywords: ['split', 'horizontal', 'right'],
		run: () => layout()?.splitActivePane('right')
	});

	push({
		id: 'layout.splitDown',
		label: 'Split down',
		category: 'layout',
		chord: chord('layout.splitDown', { modifier: 'mod+alt', key: '\\' }),
		allowInContent: true,
		keywords: ['split', 'vertical', 'down'],
		run: () => layout()?.splitActivePane('down')
	});

	push({
		id: 'layout.splitFibonacci',
		label: 'Fibonacci split',
		category: 'layout',
		chord: chord('layout.splitFibonacci', { modifier: 'mod+ctrl', key: '\\' }),
		allowInContent: true,
		keywords: ['split', 'fibonacci', 'spiral'],
		run: () => layout()?.splitActivePaneFibonacci()
	});

	push({
		id: 'layout.frame',
		label: 'Frame active pane',
		category: 'layout',
		chord: chord('layout.frame', { modifier: 'mod+alt', key: 'f' }),
		allowInContent: true,
		keywords: ['maximize', 'fullscreen', 'focus'],
		run: () => layout()?.frameActive()
	});

	const paneFocus = (
		id: string,
		label: string,
		direction: 'left' | 'right' | 'up' | 'down',
		key: string,
		altChords?: ShortcutChord[]
	) =>
		push({
			id,
			label,
			category: 'layout',
			chord: chord(id, { modifier: 'mod', key }),
			altChords: alts(id, altChords),
			allowInContent: true,
			keywords: ['pane', 'focus', direction, 'super'],
			run: () => layout()?.focusAdjacentPane(direction)
		});

	// Super+arrow matches Omarchy. On macOS Super is ⌘ (`mod`); keep ⌃ as an alias
	// because Spaces often eats ⌃←/→, and keep the previous ⌘⇧←/→ fallback.
	const macPaneFocusAlts = (key: string): ShortcutChord[] | undefined => {
		if (!isMacPlatform()) return undefined;
		const alts: ShortcutChord[] = [{ modifier: 'ctrl', key }, { modifier: 'ctrl+alt', key }];
		if (key === 'ArrowLeft' || key === 'ArrowRight') {
			alts.push({ modifier: 'mod+shift', key });
		}
		return alts;
	};
	paneFocus('pane.focusLeft', 'Focus pane left', 'left', 'ArrowLeft', macPaneFocusAlts('ArrowLeft'));
	paneFocus(
		'pane.focusRight',
		'Focus pane right',
		'right',
		'ArrowRight',
		macPaneFocusAlts('ArrowRight')
	);
	paneFocus('pane.focusUp', 'Focus pane up', 'up', 'ArrowUp', macPaneFocusAlts('ArrowUp'));
	paneFocus('pane.focusDown', 'Focus pane down', 'down', 'ArrowDown', macPaneFocusAlts('ArrowDown'));

	const paneResize = (
		id: string,
		label: string,
		axis: 'horizontal' | 'vertical',
		delta: number,
		primary: ShortcutChord
	) =>
		push({
			id,
			label,
			category: 'layout',
			chord: chord(id, primary),
			allowInContent: true,
			keywords: ['pane', 'resize', axis === 'horizontal' ? 'width' : 'height'],
			run: () => layout()?.nudgeActivePaneSize(axis, delta)
		});

	const nudge = PANE_KEYBOARD_NUDGE_STEP;
	paneResize('pane.growWidth', 'Grow pane width', 'horizontal', nudge, { modifier: 'mod', key: '=' });
	paneResize('pane.shrinkWidth', 'Shrink pane width', 'horizontal', -nudge, {
		modifier: 'mod',
		key: '-'
	});
	paneResize('pane.growHeight', 'Grow pane height', 'vertical', nudge, {
		modifier: 'mod+shift',
		key: '='
	});
	paneResize('pane.shrinkHeight', 'Shrink pane height', 'vertical', -nudge, {
		modifier: 'mod+shift',
		key: '-'
	});

	// Legacy host hooks — prefer `buildDemoShellActionCatalog` in the demo shell.
	push(
		onOpenSettings
			? {
					id: 'settings.open',
					label: 'Open settings',
					category: 'system',
					chord: chord('settings.open', { modifier: 'mod+shift', key: ',' }),
					allowInContent: true,
					keywords: ['preferences', 'options', 'keybindings'],
					run: () => onOpenSettings()
				}
			: null
	);
	push(
		onCommandPalette
			? {
					id: 'commandPalette.toggle',
					label: 'Command palette',
					category: 'system',
					chord: chord('commandPalette.toggle', { modifier: 'mod', key: ' ' }),
					allowInContent: true,
					keywords: ['search', 'commands'],
					run: () => onCommandPalette()
				}
			: null
	);
	push(
		onToggleThemePalette
			? {
					id: 'theme.openPalette',
					label: 'Switch theme',
					category: 'system',
					chord: chord('theme.openPalette', { modifier: 'alt', key: 't' }),
					allowInContent: true,
					keywords: ['theme', 'appearance', 'color', 'preset', 'palette'],
					run: () => onToggleThemePalette()
				}
			: null
	);

	return actions;
}
