import type { ActionDef } from './types.ts';
import type { ShortcutChord } from '../shortcuts/types.ts';

export interface DemoShellActionOptions {
	chords?: Record<string, ShortcutChord | null>;
	onToggleExplorer?: () => void;
	onToggleSidebar?: (side: 'left' | 'right') => void;
	onToggleCommandPalette?: () => void;
	onToggleThemePalette?: () => void;
	onOpenSettings?: () => void;
	onBrowserZoom?: (delta: number) => void;
}

/**
 * Shell chrome actions from Trellis Studio / shell-builder — layered on top of the
 * layout catalog (explorer, reload, devtools, zoom). No duplicate tab/layout ids.
 */
export function buildDemoShellActionCatalog(options: DemoShellActionOptions): ActionDef[] {
	const {
		onToggleExplorer,
		onToggleSidebar,
		onToggleCommandPalette,
		onToggleThemePalette,
		onOpenSettings,
		onBrowserZoom
	} = options;
	const overrides = options.chords;
	const actions: ActionDef[] = [];

	const chord = (id: string, fallback: ShortcutChord): ShortcutChord | undefined => {
		const override = overrides ? overrides[id] : undefined;
		if (overrides && Object.prototype.hasOwnProperty.call(overrides, id)) {
			return override ?? undefined;
		}
		return fallback;
	};

	const push = (action: ActionDef | null) => {
		if (action) actions.push(action);
	};

	if (onBrowserZoom) {
		push({
			id: 'browser.zoomIn',
			label: 'Zoom in',
			category: 'browser',
			chord: chord('browser.zoomIn', { modifier: 'ctrl+shift', key: '=' }),
			allowInContent: true,
			keywords: ['zoom', 'scale', 'magnify'],
			run: () => onBrowserZoom(0.1)
		});
		push({
			id: 'browser.zoomOut',
			label: 'Zoom out',
			category: 'browser',
			chord: chord('browser.zoomOut', { modifier: 'ctrl+shift', key: '-' }),
			allowInContent: true,
			keywords: ['zoom', 'scale'],
			run: () => onBrowserZoom(-0.1)
		});
	}

	push(
		onToggleExplorer
			? {
					id: 'explorer.toggle',
					label: 'Focus explorer',
					category: 'navigation',
					chord: chord('explorer.toggle', { modifier: 'ctrl', key: '/' }),
					keywords: ['files', 'sidebar', 'toggle', 'focus', 'explorer'],
					allowInContent: true,
					run: () => onToggleExplorer()
				}
			: null
	);

	if (onToggleSidebar) {
		push({
			id: 'sidebar.left',
			label: 'Toggle left sidebar',
			category: 'navigation',
			chord: chord('sidebar.left', { modifier: 'ctrl', key: '[' }),
			keywords: ['sidebar', 'panel', 'show', 'hide'],
			allowInContent: true,
			run: () => onToggleSidebar('left')
		});
		push({
			id: 'sidebar.right',
			label: 'Toggle right sidebar',
			category: 'navigation',
			chord: chord('sidebar.right', { modifier: 'ctrl', key: ']' }),
			keywords: ['sidebar', 'panel', 'show', 'hide'],
			allowInContent: true,
			run: () => onToggleSidebar('right')
		});
	}

	push(
		onToggleCommandPalette
			? {
					id: 'commandPalette.toggle',
					label: 'Command palette',
					category: 'system',
					chord: chord('commandPalette.toggle', { modifier: 'ctrl', key: 'k' }),
					allowInContent: true,
					keywords: ['search', 'commands', 'palette'],
					run: () => onToggleCommandPalette()
				}
			: null
	);

	push(
		onToggleThemePalette
			? {
					id: 'theme.openPalette',
					label: 'Switch theme',
					category: 'system',
					chord: chord('theme.openPalette', { modifier: 'alt+shift', key: 't' }),
					allowInContent: true,
					keywords: ['theme', 'appearance', 'color', 'preset', 'palette'],
					run: () => onToggleThemePalette()
				}
			: null
	);

	push({
		id: 'window.reload',
		label: 'Reload window',
		category: 'system',
		chord: chord('window.reload', { modifier: 'mod', key: 'r' }),
		keywords: ['reload', 'refresh', 'restart', 'window'],
		allowInContent: true,
		run: () => {
			if (typeof location !== 'undefined') location.reload();
		}
	});

	push({
		id: 'window.devtools',
		label: 'Toggle developer tools',
		category: 'system',
		keywords: ['devtools', 'developer tools', 'inspect', 'console'],
		allowInContent: true,
		run: () => {
			// ⌘⌥I / F12 are owned by the browser and the native shell menu; the
			// webview must not register a chord here or it swallows the OS shortcut.
			console.info('Developer tools: use F12 / ⌥⌘I (browser) or the View menu (desktop).');
		}
	});

	push(
		onOpenSettings
			? {
					id: 'settings.open',
					label: 'Open settings',
					category: 'system',
					chord: chord('settings.open', { modifier: 'ctrl+shift', key: ',' }),
					keywords: ['preferences', 'options', 'keybindings'],
					allowInContent: true,
					run: () => onOpenSettings()
				}
			: null
	);

	return actions;
}

export function defaultTabCloseChord(): ShortcutChord {
	return { modifier: 'ctrl', key: 'w' };
}

/** ⌥X also covers browsers, which keep Ctrl+W for themselves outside macOS. */
export function defaultTabCloseAltChords(): ShortcutChord[] {
	return [{ modifier: 'alt', key: 'x' }];
}
