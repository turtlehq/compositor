<script lang="ts">
	import { browser } from '$app/environment';
	import { mount, onMount, createRawSnippet, unmount, type Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import '$lib/horizon-layout.css';
	import HorizonLayout from '$lib/HorizonLayout.svelte';
	import EmptyPane from './EmptyPane.svelte';
	import CompositorProjectionChooser from './CompositorProjectionChooser.svelte';
	import FloatingDesktopHost from './FloatingDesktopHost.svelte';
	import NoteEditor from './NoteEditor.svelte';
	import GroupPane from './fullscreen/GroupPane.svelte';
	import PaneActionsMenu from './PaneActionsMenu.svelte';
	import PinOverlay from './PinOverlay.svelte';
	import Icon from '$lib/icons/Icon.svelte';
	import {
		addPaneToLayout,
		collectTabViewIds,
		createLayoutHandle,
		findTabGroupForViewId,
		focusViewTab,
		removeViewFromLayout,
		resolveLayoutScopeForView,
		splitNewPaneInLayout,
		isMaximizedForView,
		toggleMaximizedView
	} from '$lib/operations.js';
	import {
		buildDemoShellActionCatalog,
		buildLayoutActionCatalog,
		registerActionShortcuts
	} from '$lib/actions/index.js';
	import CommandPalette from './CommandPalette.svelte';
	import { demoChrome } from './demoChrome.svelte.js';
	import { createShortcutRoot, formatChord } from '$lib/shortcuts/index.js';
	import type { ShortcutChord } from '$lib/shortcuts/types.js';
	import { resolveEffectiveMotion } from '$lib/motion.js';
	import { validateConfig } from '$lib/utils.js';
	import type { ActionDef } from '$lib/actions/index.js';
	import type { Id, LayoutConfig, TabGroupConfig, View } from '$lib/types.js';
	import SettingsModal from './settings/SettingsModal.svelte';
	import WorkspaceDesktopModal from './WorkspaceDesktopModal.svelte';
	import { Button } from './ui/button/index.js';
	import { Kbd } from './ui/kbd/index.js';
	import * as Tooltip from './ui/tooltip/index.js';
	import { applyDemoChromeTokens, applyDemoTheme, demoThemeFromSettings } from './demoTheme.js';
	import {
		settings,
		persistSettings,
		persistChords,
		persistWorkspaceState,
		loadWorkspaceState,
		loadPinOverlay,
		persistPinOverlay,
		applyWorkspaceProjection,
		isWorkspaceProjectionPending,
		makePendingWorkspace,
		newWorkspaceId,
		chordOverrides,
		settingsModalUi,
		SIDEBAR_MIN_WIDTH,
		SIDEBAR_MAX_WIDTH,
		SIDEBAR_DEFAULT_WIDTH
	} from './demoState.svelte.ts';
	import type { PinOverlayUiState, Workspace, WorkspaceState } from './demoState.svelte.ts';
	import type { CompositorMode } from './compositorModes.js';
	import { COMPOSITOR_MODE_CATALOG } from './compositorModes.js';
	import {
		buildDemoLayoutForPreset,
		defaultLayoutPresetForMode,
		zedLikeRightTabId,
		type LayoutPresetId
	} from './compositor/layoutPresets.js';
	import { defaultFloatingPreset, type FloatingPresetId } from './compositor/floatingPresets.js';
	import {
		addFloatingFrame,
		cycleFloatingFocus,
		initFloatingWorkspace,
		isFloatingWorkspace,
		raiseFrame,
		removeFrame
	} from './floatingWorkspace.js';
	import type { NormalizedRect } from './compositor/floatingTypes.js';
	import WorkspaceBar from './WorkspaceBar.svelte';
	import type { WorkspaceIconId } from './workspaceIcons.js';

	type PaneDirection = 'left' | 'right' | 'up' | 'down';

	function leaf(inner: string): Snippet {
		return createRawSnippet(() => ({ render: () => `<div class="leaf">${inner}</div>` }));
	}

	// Renders a live Svelte component as a pane-body snippet. HorizonLayout
	// renders snippets via `{@render ...}`, which cannot mount components
	// directly — so we expose an empty host element and mount into it.
	function componentSnippet(
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		component: any,
		props: Record<string, unknown> = {}
	): Snippet {
		return createRawSnippet(() => ({
			render: () => `<div class="hl-host"></div>`,
			setup: (element) => {
				const instance = mount(component as never, { target: element, props });
				return () => unmount(instance);
			}
		}));
	}

	// ── Notes ──
	// Each note pane is a plain textarea with its own title/body state, so we
	// can test groups and notes together. Keyed by the note's view id.
	const notes = $state<Record<string, { title: string; body: string }>>({});

	function noteSnippet(id: Id): Snippet {
		if (!notes[id]) notes[id] = { title: 'Untitled note', body: '' };
		return componentSnippet(NoteEditor, {
			get title() {
				return notes[id]?.title ?? '';
			},
			get value() {
				return notes[id]?.body ?? '';
			},
			onTitleChange: (next: string) => {
				if (!notes[id]) return;
				notes[id].title = next;
				syncNoteView(id);
			},
			onValueChange: (next: string) => {
				if (!notes[id]) return;
				notes[id].body = next;
				syncNoteView(id);
			}
		});
	}

	function syncNoteView(id: Id) {
		const view = views.get(id);
		const note = notes[id];
		if (!view || !note) return;
		const words = note.body.trim() ? note.body.trim().split(/\s+/).length : 0;
		views.set(id, {
			...view,
			title: note.title || 'Untitled note',
			badge: words > 0 ? words : undefined
		});
	}

	const views = new SvelteMap<Id, View>();

	function genericView(id: Id): View {
		return {
			title: id.replace(/^pane:/, 'Pane '),
			icon: iconCircleDashed,
			snippet: leaf(`New pane · ${id}`)
		};
	}

	views.set('explorer', {
		title: 'Explorer',
		icon: iconFolder,
		snippet: leaf(
			'src/<br/>&nbsp;├─ lib/<br/>&nbsp;│&nbsp;&nbsp;├─ HorizonLayout.svelte<br/>&nbsp;│&nbsp;&nbsp;├─ TabGroup.svelte<br/>&nbsp;│&nbsp;&nbsp;└─ operations.ts<br/>&nbsp;└─ routes/'
		)
	});
	views.set('search', { title: 'Search', icon: iconSearch, snippet: leaf('Find in files…') });
	views.set('editor', {
		title: 'HorizonLayout.svelte',
		icon: iconCode,
		snippet: leaf('&lt;HorizonLayout bind:config {views} /&gt;')
	});
	views.set('preview', { title: 'Preview', icon: iconEye, snippet: leaf('Rendered output') });
	views.set('problems', {
		title: 'Problems',
		icon: iconAlert,
		tone: 'warning',
		badge: 2,
		snippet: leaf('2 errors · 0 warnings')
	});
	views.set('terminal', { title: 'Terminal', icon: iconTerm, snippet: snippetTerminal });

	// Content-driven tab state: the terminal pane pushes busy/tone/badge so the
	// tab shows a spinner while running, turns red on failure, and badges runs.
	let termState = $state<'idle' | 'running' | 'success' | 'error'>('idle');
	let termRuns = $state(0);

	function syncTerminalView() {
		const view = views.get('terminal');
		if (!view) return;
		views.set('terminal', {
			...view,
			busy: termState === 'running',
			tone: termState === 'error' ? 'danger' : termState === 'success' ? 'success' : 'neutral',
			badge: termRuns > 0 ? termRuns : undefined
		});
	}

	function runTerminal() {
		if (termState === 'running') return;
		termState = 'running';
		syncTerminalView();
		setTimeout(() => {
			termRuns += 1;
			termState = 'success';
			syncTerminalView();
		}, 1600);
	}

	function failTerminal() {
		if (termState === 'running') return;
		termState = 'running';
		syncTerminalView();
		setTimeout(() => {
			termState = 'error';
			syncTerminalView();
		}, 1200);
	}
	views.set('inspector', {
		title: 'Inspector',
		icon: iconGauge,
		snippet: leaf('LayoutConfig { root, maximizedView }')
	});
	views.set('outline', {
		title: 'Outline',
		icon: iconList,
		snippet: leaf('— root<br/>&nbsp;&nbsp;— editor<br/>&nbsp;&nbsp;— inspector')
	});

	function randomPaneId(): Id {
		return `pane:${Math.random().toString(36).slice(2, 7)}`;
	}

	let paneSeq = 0;
	function createPane(): Id {
		paneSeq += 1;
		const id = randomPaneId();
		views.set(id, {
			title: `Pane ${paneSeq}`,
			icon: iconCircleDashed,
			snippet: emptyPaneSnippet(id)
		});
		return id;
	}

	// The empty pane presents pane-creation actions; picking one replaces the
	// empty pane in place with the chosen view.
	function emptyPaneSnippet(id: Id): Snippet {
		return componentSnippet(EmptyPane, {
			onOpenNote: () => replaceWithNote(id),
			onOpenGroup: () => replaceWithGroup(id),
			onOpenTerminal: () => replaceWith(id, 'terminal'),
			onOpenEditor: () => replaceWith(id, 'editor')
		});
	}

	// Swap the view rendered by an existing tab, keeping its layout position.
	function replaceWith(id: Id, targetId: Id) {
		const view = views.get(targetId);
		if (!view) return;
		views.set(id, view);
		setActiveView(id);
	}

	let noteSeq = 0;
	function replaceWithNote(id: Id) {
		noteSeq += 1;
		notes[id] = { title: `Note ${noteSeq}`, body: '' };
		views.set(id, {
			title: notes[id].title,
			icon: iconNote,
			snippet: noteSnippet(id)
		});
		setActiveView(id);
	}

	/** Cmd+Space / `tab.new` delegates to the mounted GroupPane for inner tab rows. */
	const groupNewTabHandlers = new SvelteMap<string, () => void>();

	function registerGroupNewTabHandler(groupId: string, handler: () => void) {
		const plain = groupId.replace(/^group:/, '');
		groupNewTabHandlers.set(plain, handler);
		return () => {
			groupNewTabHandlers.delete(plain);
		};
	}

	function setGroupLayout(groupId: string, next: LayoutConfig) {
		const plain = groupId.replace(/^group:/, '');
		activeWorkspace.groupLayouts[groupId] = next;
		activeWorkspace.groupLayouts[plain] = next;
		activeWorkspace.groupLayouts[`group:${plain}`] = next;
	}

	function getGroupLayout(groupId: string): LayoutConfig | undefined {
		return (
			groupLayouts[groupId] ??
			groupLayouts[`group:${groupId}`] ??
			groupLayouts[groupId.replace(/^group:/, '')]
		);
	}

	function runGroupNewTabIfScoped(): boolean {
		if (!activeView) return false;
		const scope = resolveLayoutScopeForView(
			config,
			activeView,
			(gid) => getGroupLayout(gid),
			getActiveGroupViewId()
		);
		if (!scope?.groupId) return false;
		const plain = scope.groupId.replace(/^group:/, '');
		const run = groupNewTabHandlers.get(plain) ?? groupNewTabHandlers.get(scope.groupId);
		if (!run) return false;
		run();
		return true;
	}

	// Groups nest a fresh HorizonLayout inside the pane body, so a group is a
	// layout within a layout — the core thing we want to exercise. Each group
	// belongs to the workspace that created it.
	let groupSeq = 0;
	function replaceWithGroup(id: Id) {
		groupSeq += 1;
		const ws = activeWorkspace;
		const groupId = id.startsWith('group:') ? id.slice(6) : id;
		const basePrefix = groupId ? `g-${groupId}` : 'g';
		const editorId = `${basePrefix}-editor`;
		const notesId = `${basePrefix}-notes`;
		if (!ws.groupLayouts[groupId] && !ws.groupLayouts[id]) {
			const initialLayout: LayoutConfig = {
				root: {
					tabs: [editorId, notesId],
					activeTabIndex: 0
				}
			};
			ws.groupLayouts[groupId] = initialLayout;
			ws.groupLayouts[id] = initialLayout;
		}
		views.set(id, {
			title: `Group ${groupSeq > 1 ? groupSeq : ''}`.trim(),
			icon: iconGroup,
			snippet: groupSnippet(ws, id),
			hideToolbar: true,
			isGroup: true
		});
		setActiveView(id);
	}

	function groupSnippet(ws: Workspace, id: Id): Snippet {
		const groupId = id.startsWith('group:') ? id.slice(6) : id;
		return componentSnippet(GroupPane, {
			groupId,
			get config() {
				return ws.groupLayouts[groupId] ?? ws.groupLayouts[id];
			},
			get tabCycleButtons() {
				return settings.tabCycleButtons;
			},
			get fullWidthTabs() {
				return settings.fullWidthTabs;
			},
			get singleTabFullWidth() {
				return settings.singleTabFullWidth;
			},
			get collapseInactiveTabs() {
				return settings.collapseInactiveTabs;
			},
			get disableDragAndDrop() {
				return settings.disableDragAndDrop || ws.compositorMode === 'floating';
			},
			groupLayouts: ws.groupLayouts,
			onConfigChange: (next: LayoutConfig) => {
				ws.groupLayouts[groupId] = next;
				ws.groupLayouts[id] = next;
			},
			onCycleTab: (_tg: TabGroupConfig, delta: -1 | 1) => {
				layoutHandle.selectAdjacentTab(delta);
			},
			onActivateView: (innerViewId: Id) => {
				setActiveView(innerViewId);
			},
			onRegisterNewTab: (handler: () => void) => registerGroupNewTabHandler(groupId, handler),
			get surface() {
				return 'flush';
			},
			get cardContentInset() {
				return false;
			},
			get insetHierarchy() {
				return settings.insetHierarchy;
			}
		});
	}

	function resolveOuterTargetViewId(): Id | null {
		if (!activeView) return null;
		if (config.root && findTabGroupForViewId(config.root, activeView)) return activeView;
		for (const [gid, glayout] of Object.entries(groupLayouts)) {
			if (glayout?.root && findTabGroupForViewId(glayout.root, activeView)) {
				if (config.root && findTabGroupForViewId(config.root, gid)) return gid;
				if (config.root && findTabGroupForViewId(config.root, `group:${gid}`))
					return `group:${gid}`;
				return gid;
			}
		}
		return null;
	}

	function createGroupTab(): Id {
		// Resolve the insertion point from the current selection *before*
		// `replaceWithGroup` moves the active view to the new group. When the
		// active view lives inside a group, this resolves to that group's
		// container tab, so the new group lands as a sibling there.
		const target = resolveOuterTargetViewId();
		const id = randomPaneId();
		replaceWithGroup(id);
		setConfig(addPaneToLayout(config, target, id));
		setActiveView(id);
		return id;
	}

	const DEFAULT_CONFIG: LayoutConfig = {
		root: {
			direction: 'horizontal',
			views: [
				{ tabs: ['explorer', 'search'], activeTabIndex: 0 },
				{
					direction: 'vertical',
					views: [
						{
							direction: 'horizontal',
							views: [
								{ tabs: ['editor', 'preview', 'problems'], activeTabIndex: 0 },
								{ tabs: ['inspector', 'outline'], activeTabIndex: 0 }
							],
							splitPoints: [0.66]
						},
						{ tabs: ['terminal'], activeTabIndex: 0 }
					],
					splitPoints: [0.7]
				}
			],
			splitPoints: [0.24]
		}
	};

	function cloneDefaultConfig(): LayoutConfig {
		return JSON.parse(JSON.stringify(DEFAULT_CONFIG)) as LayoutConfig;
	}

	// Rehydrate view descriptors for every workspace (including tabs that live
	// only inside nested group layouts) and validate each workspace's config.
	function hydrateWorkspaces(state: WorkspaceState): WorkspaceState {
		for (const ws of state.workspaces) {
			if (isWorkspaceProjectionPending(ws)) continue;
			if (ws.compositorMode === 'floating') {
				ws.frameOrder ??= [];
				ws.frames ??= {};
				for (const frame of Object.values(ws.frames)) {
					if (!frame?.layout) continue;
					for (const id of collectTabViewIds(frame.layout)) {
						if (!views.has(id)) views.set(id, genericView(id));
					}
				}
				continue;
			}
			for (const id of collectTabViewIds(ws.config)) {
				if (!views.has(id)) views.set(id, genericView(id));
			}
			for (const groupConfig of Object.values(ws.groupLayouts)) {
				for (const id of collectTabViewIds(groupConfig)) {
					if (!views.has(id)) views.set(id, genericView(id));
				}
			}
			try {
				validateConfig(ws.config, views, {
					minWidthRatio: settings.minWidthRatio,
					minHeightRatio: settings.minHeightRatio
				});
			} catch {
				ws.config = cloneDefaultConfig();
			}
		}
		return state;
	}

	const workspaceState = $state<WorkspaceState>(
		hydrateWorkspaces(loadWorkspaceState(DEFAULT_CONFIG))
	);
	let workspaceIndexBeforePending = $state(0);
	const activeWorkspace = $derived(workspaceState.workspaces[workspaceState.activeIndex]!);

	// ── Persistent cross-space Pin Overlay (ADR-0011) ──
	const initialPinOverlay = loadPinOverlay();
	initialPinOverlay.tabs = initialPinOverlay.tabs.filter((id) => views.has(id));
	if (initialPinOverlay.tabs.length === 0) {
		initialPinOverlay.activeTab = null;
		initialPinOverlay.open = false;
	} else if (!initialPinOverlay.activeTab || !initialPinOverlay.tabs.includes(initialPinOverlay.activeTab)) {
		initialPinOverlay.activeTab = initialPinOverlay.tabs[0]!;
	}
	const pinOverlay = $state<PinOverlayUiState>(initialPinOverlay);

	$effect(() => {
		persistPinOverlay(pinOverlay);
	});
	/** Bumped when OS `prefers-reduced-motion` changes (ADR-0006). */
	let motionPreferenceRevision = $state(0);
	const effectiveMotion = $derived.by(() => {
		void motionPreferenceRevision;
		return resolveEffectiveMotion(settings.motion);
	});
	const activeFloating = $derived(isFloatingWorkspace(activeWorkspace));
	const chooserOpen = $derived(isWorkspaceProjectionPending(activeWorkspace));
	const config = $derived(activeWorkspace.config);
	const activeView = $derived(activeWorkspace.activeView);
	const groupLayouts = $derived(activeWorkspace.groupLayouts);

	function setConfig(next: LayoutConfig) {
		activeWorkspace.config = next;
	}

	function setActiveView(id: Id | undefined) {
		activeWorkspace.activeView = id;
	}

	function selectWorkspace(index: number) {
		const count = workspaceState.workspaces.length;
		if (count === 0) return;
		workspaceState.activeIndex = ((index % count) + count) % count;
	}

	function cycleWorkspace(delta: -1 | 1) {
		selectWorkspace(workspaceState.activeIndex + delta);
	}

	function nextWorkspaceName(): string {
		const used = new Set(workspaceState.workspaces.map((ws) => ws.name));
		let n = 1;
		while (used.has(`Desktop ${n}`)) n += 1;
		return `Desktop ${n}`;
	}

	function addWorkspace() {
		workspaceIndexBeforePending = workspaceState.activeIndex;
		const ws = makePendingWorkspace(nextWorkspaceName());
		workspaceState.workspaces.push(ws);
		workspaceState.activeIndex = workspaceState.workspaces.length - 1;
	}

	function applyProjectionToWorkspace(
		ws: Workspace,
		mode: CompositorMode,
		preset?: LayoutPresetId | FloatingPresetId
	) {
		const entry = COMPOSITOR_MODE_CATALOG.find((e) => e.id === mode);
		if (!entry?.enabled) return;
		if (mode === 'floating') {
			const fp = preset === 'empty' || preset === 'editor' ? preset : defaultFloatingPreset();
			initFloatingWorkspace(ws, fp, (p) => {
				if (p === 'editor') return { viewId: 'editor' };
				return null;
			});
			return;
		}
		if (mode === 'tiling') {
			const tilingPreset =
				preset === 'empty' || preset === 'zed-like' ? preset : defaultLayoutPresetForMode('tiling');
			const { config: layout, activeView: viewId } = buildDemoLayoutForPreset(
				tilingPreset,
				createPane
			);
			if (tilingPreset === 'zed-like') {
				const editor = views.get('editor');
				const rightTab = zedLikeRightTabId(layout);
				if (editor && rightTab) {
					views.set(rightTab, { ...editor, title: 'Untitled' });
				}
			}
			applyWorkspaceProjection(ws, mode, { config: layout, activeView: viewId }, tilingPreset);
		}
	}

	function confirmWorkspaceProjection(
		mode: CompositorMode,
		preset?: LayoutPresetId | FloatingPresetId
	) {
		const ws = activeWorkspace;
		if (!isWorkspaceProjectionPending(ws)) return;
		applyProjectionToWorkspace(ws, mode, preset);
	}

	function ensureFloatingFields(ws: Workspace) {
		ws.frameOrder ??= [];
		ws.frames ??= {};
		if (ws.focusedFrameId === undefined) ws.focusedFrameId = null;
	}

	function floatingFocusFrame(frameId: string) {
		const ws = activeWorkspace;
		ensureFloatingFields(ws);
		raiseFrame(ws, frameId);
	}

	function floatingMoveFrame(frameId: string, rect: NormalizedRect) {
		const ws = activeWorkspace;
		const frame = ws.frames?.[frameId];
		if (!frame) return;
		frame.rect = rect;
	}

	function floatingFrameById(frameId: string) {
		return activeWorkspace.frames?.[frameId];
	}

	function floatingCloseTab(frameId: string, viewId: Id) {
		const ws = activeWorkspace;
		ensureFloatingFields(ws);
		const frame = ws.frames![frameId];
		if (!frame?.layout.root) return;
		const next = removeViewFromLayout(frame.layout, viewId);
		frame.layout = next;
		const remaining = collectTabViewIds(next);
		if (remaining.length === 0) {
			removeFrame(ws, frameId);
			return;
		}
		if (frame.activeView === viewId) {
			frame.activeView = remaining[0];
		}
		if (!viewReferencedElsewhere(viewId)) views.delete(viewId);
	}

	function floatingCloseFocusedFrame() {
		const ws = activeWorkspace;
		const fid = ws.focusedFrameId;
		const frame = fid ? ws.frames?.[fid] : undefined;
		const viewId = frame?.activeView;
		if (fid && viewId) floatingCloseTab(fid, viewId);
	}

	function floatingSplitPane(frameId: string, viewId: Id, direction: PaneDirection) {
		const frame = floatingFrameById(frameId);
		if (!frame?.layout.root) return;
		const newId = createPane();
		const result = splitNewPaneInLayout(frame.layout, viewId, direction, newId, validateOptions);
		if (result.newViewId) {
			frame.activeView = result.newViewId;
			frame.layout = result.config;
		} else {
			views.delete(newId);
		}
	}

	function floatingToggleTabMax(frameId: string, viewId: Id) {
		const frame = floatingFrameById(frameId);
		if (!frame) return;
		frame.layout = toggleMaximizedView(frame.layout, viewId, 'tab');
	}

	function floatingTogglePaneMax(frameId: string, viewId: Id) {
		const frame = floatingFrameById(frameId);
		if (!frame) return;
		frame.layout = toggleMaximizedView(frame.layout, viewId, 'pane');
	}

	function floatingToggleHostMax(frameId: string) {
		const frame = floatingFrameById(frameId);
		if (!frame) return;
		frame.hostMaximized = !frame.hostMaximized;
	}

	function floatingAddTab(frameId: string, tabGroup: TabGroupConfig) {
		const id = createPane();
		tabGroup.tabs.push(id);
		tabGroup.activeTabIndex = tabGroup.tabs.length - 1;
		const frame = floatingFrameById(frameId);
		if (frame) frame.activeView = id;
	}

	function floatingActivateTab(frameId: string, viewId: Id | undefined) {
		const frame = floatingFrameById(frameId);
		if (frame && viewId) {
			frame.activeView = viewId;
			floatingFocusFrame(frameId);
		}
	}

	function floatingOpenEditor() {
		const ws = activeWorkspace;
		ensureFloatingFields(ws);
		addFloatingFrame(ws, 'editor');
	}

	function floatingOpenTerminal() {
		const ws = activeWorkspace;
		ensureFloatingFields(ws);
		addFloatingFrame(ws, 'terminal');
	}

	function floatingOpenNote() {
		const ws = activeWorkspace;
		ensureFloatingFields(ws);
		const id = createPane();
		replaceWithNote(id);
		addFloatingFrame(ws, id);
	}

	function floatingOpenGroup() {
		const ws = activeWorkspace;
		ensureFloatingFields(ws);
		const id = createPane();
		replaceWithGroup(id);
		addFloatingFrame(ws, id);
	}

	function cancelPendingWorkspace() {
		const idx = workspaceState.activeIndex;
		const ws = workspaceState.workspaces[idx];
		if (!ws || !isWorkspaceProjectionPending(ws)) return;
		if (workspaceState.workspaces.length <= 1) return;
		workspaceState.workspaces.splice(idx, 1);
		workspaceState.activeIndex = Math.min(
			workspaceIndexBeforePending,
			workspaceState.workspaces.length - 1
		);
	}

	function closeWorkspace(index: number) {
		if (workspaceState.workspaces.length <= 1) return;
		workspaceState.workspaces.splice(index, 1);
		if (index < workspaceState.activeIndex) workspaceState.activeIndex -= 1;
		else if (index === workspaceState.activeIndex)
			workspaceState.activeIndex = Math.min(index, workspaceState.workspaces.length - 1);
	}

	function closeActiveWorkspace() {
		closeWorkspace(workspaceState.activeIndex);
	}

	function renameWorkspace(index: number, name: string) {
		const ws = workspaceState.workspaces[index];
		if (ws) ws.name = name;
	}

	function setWorkspaceIcon(index: number, icon: WorkspaceIconId) {
		const ws = workspaceState.workspaces[index];
		if (ws) ws.icon = icon;
	}

	function reorderWorkspaces(from: number, to: number) {
		const arr = workspaceState.workspaces;
		const activeId = arr[workspaceState.activeIndex]?.id;
		const [moved] = arr.splice(from, 1);
		if (!moved) return;
		arr.splice(to, 0, moved);
		const idx = arr.findIndex((w) => w.id === activeId);
		workspaceState.activeIndex = idx >= 0 ? idx : 0;
	}

	function nextDuplicateName(base: string): string {
		const used = new Set(workspaceState.workspaces.map((ws) => ws.name));
		const simple = `${base} copy`;
		if (!used.has(simple)) return simple;
		let n = 2;
		while (used.has(`${base} copy ${n}`)) n += 1;
		return `${base} copy ${n}`;
	}

	function duplicateWorkspace(index: number) {
		const src = workspaceState.workspaces[index];
		if (!src || isWorkspaceProjectionPending(src)) return;
		const clone = JSON.parse(JSON.stringify(src)) as Workspace;
		clone.id = newWorkspaceId();
		clone.name = nextDuplicateName(src.name);
		workspaceState.workspaces.push(clone);
		workspaceState.activeIndex = workspaceState.workspaces.length - 1;
	}

	function resetWorkspaceLayout(index: number) {
		const ws = workspaceState.workspaces[index];
		if (!ws || isWorkspaceProjectionPending(ws)) return;
		if (ws.compositorMode === 'floating') {
			const fp = ws.floatingPreset ?? defaultFloatingPreset();
			initFloatingWorkspace(ws, fp, (p) => {
				if (p === 'editor') return { viewId: 'editor' };
				return null;
			});
			return;
		}
		const tilingPreset = ws.layoutPreset ?? defaultLayoutPresetForMode('tiling');
		applyProjectionToWorkspace(ws, 'tiling', tilingPreset);
	}

	let settingsOpen = $state(false);
	let desktopSettingsOpen = $state(false);

	function openDesktopSettings() {
		if (isWorkspaceProjectionPending(activeWorkspace)) return;
		desktopSettingsOpen = true;
	}
	let demoRoot = $state<HTMLDivElement | null>(null);
	let pageZoom = $state(1);
	let clockNow = $state(new Date());

	const clockLabel = $derived(
		new Intl.DateTimeFormat(undefined, {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		}).format(clockNow)
	);

	const validateOptions = $derived({
		maxDepth: settings.maxDepth,
		minWidthRatio: settings.minWidthRatio,
		minHeightRatio: settings.minHeightRatio
	});

	function getActiveGroupViewId(): string | null {
		if (!activeView) return null;
		for (const [gid, glayout] of Object.entries(groupLayouts)) {
			if (glayout?.root && findTabGroupForViewId(glayout.root, activeView)) {
				if (config.root && findTabGroupForViewId(config.root, gid)) return gid;
				if (config.root && findTabGroupForViewId(config.root, `group:${gid}`))
					return `group:${gid}`;
				return gid;
			}
		}
		if (activeView.startsWith('group:') || groupLayouts[activeView]) return activeView;
		return null;
	}

	const layoutHandle = $derived(
		createLayoutHandle({
			getConfig: () => config,
			setConfig: (next) => {
				setConfig(next);
			},
			getActiveTabId: () => activeView ?? null,
			setActiveTabId: (id) => {
				setActiveView(id);
			},
			closeTab: (id) => closePane(id),
			createPane,
			getGroupLayout: (groupId) =>
				groupLayouts[groupId] ??
				groupLayouts[`group:${groupId}`] ??
				groupLayouts[groupId.replace(/^group:/, '')],
			setGroupLayout,
			getActiveGroupViewId,
			...validateOptions
		})
	);

	const layoutCatalog = $derived(
		activeFloating
			? []
			: buildLayoutActionCatalog({
					resolveLayout: () => layoutHandle,
					chords: chordOverrides,
					onNewTab: () => {
						if (runGroupNewTabIfScoped()) return;
						const id = createPane();
						const target = resolveOuterTargetViewId();
						setConfig(addPaneToLayout(config, target, id));
						setActiveView(id);
					},
					onNewGroup: () => {
						createGroupTab();
					}
				})
	);

	const shellCatalog = $derived(
		buildDemoShellActionCatalog({
			chords: chordOverrides,
			onToggleExplorer: () => focusExplorer(),
			onToggleSidebar: toggleSidebar,
			onToggleCommandPalette: () => demoChrome.toggleCommandPalette(),
			onToggleThemePalette: () => demoChrome.toggleThemePalette(),
			onOpenSettings: () => {
				settingsOpen = true;
			},
			onBrowserZoom: (delta) => applyPageZoom(delta)
		})
	);

	function resolveActionChord(
		id: string,
		fallback: ShortcutChord,
		altChords?: ShortcutChord[]
	): Pick<ActionDef, 'chord' | 'altChords'> {
		if (Object.prototype.hasOwnProperty.call(chordOverrides, id)) {
			const override = chordOverrides[id];
			return override ? { chord: override } : {};
		}
		return { chord: fallback, altChords };
	}

	const floatingCatalog = $derived<ActionDef[]>(
		activeFloating
			? [
					{
						id: 'floating.frame.next',
						label: 'Next window',
						category: 'workspace',
						...resolveActionChord('floating.frame.next', { modifier: 'mod', key: '.' }, [
							{ modifier: 'ctrl', key: '.' }
						]),
						allowInContent: true,
						run: () => cycleFloatingFocus(activeWorkspace, 1)
					},
					{
						id: 'floating.frame.prev',
						label: 'Previous window',
						category: 'workspace',
						...resolveActionChord('floating.frame.prev', { modifier: 'mod', key: ',' }, [
							{ modifier: 'ctrl', key: ',' }
						]),
						allowInContent: true,
						run: () => cycleFloatingFocus(activeWorkspace, -1)
					},
					{
						id: 'floating.frame.close',
						label: 'Close window',
						category: 'workspace',
						...resolveActionChord('floating.frame.close', { modifier: 'ctrl', key: 'w' }, [
							{ modifier: 'alt', key: 'x' }
						]),
						allowInContent: true,
						run: floatingCloseFocusedFrame
					}
				]
			: []
	);

	const catalog = $derived<ActionDef[]>([
		...layoutCatalog,
		...shellCatalog,
		...floatingCatalog,
		{
			id: 'workspace.new',
			label: 'New workspace',
			category: 'workspace',
			...resolveActionChord('workspace.new', { modifier: 'ctrl+alt', key: 'n' }, [
				{ modifier: 'ctrl+shift', key: 'd' }
			]),
			allowInContent: true,
			keywords: ['desktop', 'space', 'workspace', 'new'],
			run: addWorkspace
		},
		{
			id: 'workspace.close',
			label: 'Close workspace',
			category: 'workspace',
			...resolveActionChord('workspace.close', { modifier: 'ctrl+alt+shift', key: 'x' }),
			allowInContent: true,
			keywords: ['desktop', 'space', 'workspace', 'close', 'delete', 'remove'],
			run: closeActiveWorkspace
		},
		{
			id: 'workspace.next',
			label: 'Next workspace',
			category: 'workspace',
			...resolveActionChord('workspace.next', { modifier: 'ctrl+alt', key: 'ArrowRight' }, [
				{ modifier: 'ctrl', key: 'PageDown' },
				{ modifier: 'ctrl', key: 'Tab' }
			]),
			allowInContent: true,
			priority: 10,
			keywords: ['desktop', 'space', 'workspace', 'next'],
			run: () => cycleWorkspace(1)
		},
		{
			id: 'workspace.prev',
			label: 'Previous workspace',
			category: 'workspace',
			...resolveActionChord('workspace.prev', { modifier: 'ctrl+alt', key: 'ArrowLeft' }, [
				{ modifier: 'ctrl', key: 'PageUp' },
				{ modifier: 'ctrl+shift', key: 'Tab' }
			]),
			allowInContent: true,
			priority: 10,
			keywords: ['desktop', 'space', 'workspace', 'previous'],
			run: () => cycleWorkspace(-1)
		}
	]);

	function chordLabel(id: string): string | null {
		const chord = catalog.find((action) => action.id === id)?.chord;
		return chord ? formatChord(chord, '') : null;
	}

	const shortcutRoot = createShortcutRoot();

	$effect(() => {
		// Let the settings recorder capture chords that are already in use.
		if (settingsModalUi.recordingChord) return;
		const unbind = registerActionShortcuts(shortcutRoot, catalog);
		return unbind;
	});

	$effect(() => {
		persistSettings();
	});

	$effect(() => {
		persistChords();
	});

	$effect(() => {
		persistWorkspaceState(workspaceState);
	});

	// Effective motion on :root — host chrome + engine share one tier (ADR-0006).
	$effect(() => {
		if (!browser) return;
		const mm = window.matchMedia('(prefers-reduced-motion: reduce)');
		const onChange = () => {
			motionPreferenceRevision++;
		};
		mm.addEventListener('change', onChange);
		return () => mm.removeEventListener('change', onChange);
	});

	$effect(() => {
		if (!browser) return;
		document.documentElement.dataset['motion'] = effectiveMotion;
	});

	// Views are shared by id across workspaces and the pin overlay, so only drop
	// a descriptor once no workspace or overlay references it.
	function viewReferencedElsewhere(id: Id): boolean {
		if (pinOverlay.tabs.includes(id)) return true;
		return workspaceState.workspaces.some(
			(ws) =>
				collectTabViewIds(ws.config).includes(id) ||
				Object.values(ws.groupLayouts).some((group) => collectTabViewIds(group).includes(id))
		);
	}

	function pinView(viewId: Id) {
		if (!views.has(viewId)) return;
		const next = removeViewFromLayout(config, viewId);
		setConfig(next);
		if (!pinOverlay.tabs.includes(viewId)) {
			pinOverlay.tabs.push(viewId);
		}
		pinOverlay.activeTab = viewId;
		pinOverlay.open = true;
		if (activeView === viewId) {
			setActiveView(collectTabViewIds(next)[0]);
		}
	}

	function unpinView(viewId: Id) {
		const idx = pinOverlay.tabs.indexOf(viewId);
		if (idx < 0) return;
		pinOverlay.tabs.splice(idx, 1);
		if (pinOverlay.tabs.length === 0) {
			pinOverlay.activeTab = null;
			pinOverlay.open = false;
		} else if (pinOverlay.activeTab === viewId) {
			pinOverlay.activeTab = pinOverlay.tabs[Math.max(0, idx - 1)] ?? pinOverlay.tabs[0] ?? null;
		}
		const target = activeView && collectTabViewIds(config).includes(activeView)
			? activeView
			: collectTabViewIds(config)[0];
		setConfig(addPaneToLayout(config, target ?? null, viewId));
		setActiveView(viewId);
	}

	function closePinnedView(viewId: Id) {
		const idx = pinOverlay.tabs.indexOf(viewId);
		if (idx < 0) return;
		pinOverlay.tabs.splice(idx, 1);
		if (pinOverlay.tabs.length === 0) {
			pinOverlay.activeTab = null;
			pinOverlay.open = false;
		} else if (pinOverlay.activeTab === viewId) {
			pinOverlay.activeTab = pinOverlay.tabs[Math.max(0, idx - 1)] ?? pinOverlay.tabs[0] ?? null;
		}
		if (!viewReferencedElsewhere(viewId)) {
			delete groupLayouts[viewId];
			const plain = viewId.replace(/^group:/, '');
			delete groupLayouts[plain];
			delete groupLayouts[`group:${plain}`];
			views.delete(viewId);
		}
	}

	function ungroupView(viewId: Id) {
		const plain = viewId.replace(/^group:/, '');
		const glayout = groupLayouts[viewId] ?? groupLayouts[plain] ?? groupLayouts[`group:${plain}`];
		if (!glayout?.root || !config.root) return;
		const lifted = collectTabViewIds(glayout);
		const parent = findTabGroupForViewId(config.root, viewId);
		if (!parent) return;
		const at = parent.tabs.indexOf(viewId);
		if (at < 0) return;
		if (lifted.length > 0) {
			for (const lid of lifted) {
				if (!views.has(lid)) {
					views.set(lid, {
						title: lid.replace(/^g-[^-]+-/, ''),
						snippet: leaf(`Unpacked pane · ${lid}`)
					});
				}
			}
			const nextTabs = [...parent.tabs];
			nextTabs.splice(at, 1, ...lifted);
			parent.tabs = nextTabs as [Id, ...Id[]];
			parent.activeTabIndex = at;
			setActiveView(lifted[0]);
		} else {
			parent.tabs.splice(at, 1);
			if (parent.tabs.length === 0) {
				setConfig(removeViewFromLayout(config, viewId));
			} else {
				parent.activeTabIndex = Math.min(parent.activeTabIndex, parent.tabs.length - 1);
			}
		}
		delete groupLayouts[viewId];
		delete groupLayouts[plain];
		delete groupLayouts[`group:${plain}`];
		setConfig({ ...config });
	}

	function handlePinShortcuts(event: KeyboardEvent) {
		if (settingsModalUi.recordingChord || settingsOpen || chooserOpen) return;
		const target = event.target as HTMLElement | null;
		const typing =
			target?.tagName === 'INPUT' ||
			target?.tagName === 'TEXTAREA' ||
			target?.isContentEditable;
		if (typing) return;

		if (event.key === 'Escape' && pinOverlay.open && pinOverlay.chassis === 'modal') {
			event.preventDefault();
			pinOverlay.open = false;
			return;
		}
		if (!event.altKey || event.metaKey || event.ctrlKey) return;
		if (event.key === '/' && !event.shiftKey) {
			event.preventDefault();
			if (pinOverlay.tabs.length > 0) pinOverlay.open = !pinOverlay.open;
		} else if (event.key.toLowerCase() === 'p' && event.shiftKey) {
			event.preventDefault();
			if (pinOverlay.tabs.length > 0) {
				pinOverlay.chassis = pinOverlay.chassis === 'modal' ? 'dock' : 'modal';
				pinOverlay.open = true;
			}
		} else if (event.key.toLowerCase() === 'p' && !event.shiftKey) {
			event.preventDefault();
			if (activeView && views.has(activeView)) pinView(activeView);
		}
	}

	function closePane(viewId: Id) {
		const next = removeViewFromLayout(config, viewId);
		delete groupLayouts[viewId];
		const plain = viewId.replace(/^group:/, '');
		delete groupLayouts[plain];
		delete groupLayouts[`group:${plain}`];
		setConfig(next);
		if (!viewReferencedElsewhere(viewId)) views.delete(viewId);
		if (activeView === viewId) {
			setActiveView(collectTabViewIds(next)[0]);
		}
	}

	function closeTabGroup(tabGroup: TabGroupConfig) {
		const ids = [...tabGroup.tabs];
		let next = config;
		for (const viewId of ids) {
			next = removeViewFromLayout(next, viewId);
			delete groupLayouts[viewId];
			const plain = viewId.replace(/^group:/, '');
			delete groupLayouts[plain];
			delete groupLayouts[`group:${plain}`];
		}
		setConfig(next);
		for (const viewId of ids) {
			if (!viewReferencedElsewhere(viewId)) views.delete(viewId);
		}
		if (activeView && ids.includes(activeView)) {
			setActiveView(collectTabViewIds(next)[0]);
		}
	}

	function splitPane(viewId: Id, direction: PaneDirection) {
		const newId = createPane();
		const result = splitNewPaneInLayout(config, viewId, direction, newId, validateOptions);
		if (result.newViewId) {
			setActiveView(result.newViewId);
			setConfig(result.config);
			focusViewTab(result.newViewId);
		} else {
			views.delete(newId);
		}
	}

	function frameTab(viewId: Id) {
		setConfig(toggleMaximizedView(config, viewId, 'tab'));
	}

	function framePane(viewId: Id) {
		setConfig(toggleMaximizedView(config, viewId, 'pane'));
	}

	function handleAddTab(tabGroup: TabGroupConfig) {
		const id = createPane();
		tabGroup.tabs.push(id);
		tabGroup.activeTabIndex = tabGroup.tabs.length - 1;
	}

	function handleRenameTab(tabId: Id, title: string) {
		const view = views.get(tabId);
		if (view) views.set(tabId, { ...view, title });
	}

	function toggleSidebar(side: 'left' | 'right') {
		if (side === 'left') settings.showLeftSidebar = !settings.showLeftSidebar;
		else settings.showRightSidebar = !settings.showRightSidebar;
	}

	function focusExplorer() {
		if (!settings.showLeftSidebar) {
			settings.showLeftSidebar = true;
		}
		const tryFocus = () => {
			const el = document.querySelector('#demo-sidebar-left .demo-sidebar__body');
			if (el instanceof HTMLElement) {
				el.focus();
				return true;
			}
			return false;
		};
		if (tryFocus()) return;
		requestAnimationFrame(() => {
			if (!tryFocus()) requestAnimationFrame(tryFocus);
		});
	}

	let activeSidebarResize = $state<'left' | 'right' | null>(null);

	function sidebarWidth(side: 'left' | 'right') {
		return side === 'left' ? settings.leftSidebarWidth : settings.rightSidebarWidth;
	}

	function setSidebarWidth(side: 'left' | 'right', width: number) {
		const next = Math.round(Math.min(Math.max(width, SIDEBAR_MIN_WIDTH), SIDEBAR_MAX_WIDTH));
		if (sidebarWidth(side) === next) return;
		if (side === 'left') settings.leftSidebarWidth = next;
		else settings.rightSidebarWidth = next;
	}

	function startSidebarResize(event: PointerEvent, side: 'left' | 'right') {
		event.preventDefault();
		event.stopPropagation();
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		activeSidebarResize = side;
		const startX = event.clientX;
		const startWidth = sidebarWidth(side);

		function move(event: PointerEvent) {
			const delta = side === 'left' ? event.clientX - startX : startX - event.clientX;
			setSidebarWidth(side, startWidth + delta);
		}

		function stop(event: PointerEvent) {
			activeSidebarResize = null;
			if (handle.hasPointerCapture(event.pointerId)) {
				handle.releasePointerCapture(event.pointerId);
			}
			handle.removeEventListener('pointermove', move);
			handle.removeEventListener('pointerup', stop);
			handle.removeEventListener('pointercancel', stop);
			persistSettings();
		}

		handle.addEventListener('pointermove', move);
		handle.addEventListener('pointerup', stop);
		handle.addEventListener('pointercancel', stop);
	}

	function resetSidebarWidth(side: 'left' | 'right') {
		setSidebarWidth(side, SIDEBAR_DEFAULT_WIDTH);
		persistSettings();
	}

	function handleSidebarResizeKey(event: KeyboardEvent, side: 'left' | 'right') {
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			const sign = side === 'left' ? 1 : -1;
			const step = (event.key === 'ArrowRight' ? 1 : -1) * sign;
			setSidebarWidth(side, sidebarWidth(side) + step * 16);
			persistSettings();
			return;
		}
		if (event.key === 'Home' || event.key === 'Enter') {
			event.preventDefault();
			resetSidebarWidth(side);
		}
	}

	function applyPageZoom(delta: number) {
		pageZoom = Math.min(2, Math.max(0.5, pageZoom + delta));
		if (demoRoot) demoRoot.style.zoom = String(pageZoom);
	}

	function applyThemePreset(presetId: string) {
		if (settings.themePresetId !== presetId) {
			settings.themePresetId = presetId;
			persistSettings();
		}
		demoChrome.closeCommandPalette();
	}

	function runPaletteAction(action: ActionDef) {
		action.run();
		if (action.id === 'theme.openPalette') return;
		demoChrome.closeCommandPalette();
	}

	$effect(() => {
		applyDemoTheme(demoThemeFromSettings(settings), demoRoot);
		if (!browser) return;
		const surfaces = demoRoot ? [document.documentElement, demoRoot] : [document.documentElement];
		applyDemoChromeTokens({ accent: settings.accent }, surfaces);
	});

	onMount(() => {
		const clockId = setInterval(() => {
			clockNow = new Date();
		}, 1000);

		// Native shell menu actions (Ctrl+Space new tab, …) invoke layout actions by id
		// through this hook, since the OS-owned chord never reaches the webview.
		const shellWindow = window as Window & { __stageInvoke?: (id: string) => void };
		shellWindow.__stageInvoke = (id) => shortcutRoot.invokeById(id);

		return () => {
			clearInterval(clockId);
			delete shellWindow.__stageInvoke;
			shortcutRoot.destroy();
		};
	});
</script>

{#snippet iconFolder()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></svg
	>{/snippet}
{#snippet iconSearch()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg
	>{/snippet}
{#snippet iconCode()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="m8 6-6 6 6 6M16 6l6 6-6 6" /></svg
	>{/snippet}
{#snippet iconEye()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle
			cx="12"
			cy="12"
			r="3"
		/></svg
	>{/snippet}
{#snippet iconAlert()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17h.01" /></svg
	>{/snippet}
{#snippet iconTerm()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m5 8 5 4-5 4M12 16h7" /></svg
	>{/snippet}
{#snippet iconGauge()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><circle cx="12" cy="12" r="9" /><path d="M12 12l4-3" /></svg
	>{/snippet}
{#snippet iconList()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg
	>{/snippet}
{#snippet iconCircleDashed()}<Icon name="circle-dashed" size={12} />{/snippet}
{#snippet iconNote()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="M14 3v4a1 1 0 0 0 1 1h4" /><path
			d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2Z"
		/><path d="M9 13h6M9 17h4" /></svg
	>{/snippet}
{#snippet iconGroup()}<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 17l9 5 9-5" /></svg
	>{/snippet}

{#snippet snippetTerminal()}
	<div class="term">
		<div class="term__status">
			{termState === 'running'
				? 'Running…'
				: termState === 'error'
					? 'Failed'
					: termState === 'success'
						? 'Passed'
						: 'Idle'}
		</div>
		<div class="term__log">
			{#if termState === 'running'}$ pnpm build…{:else if termState === 'error'}$ pnpm build<br />✖
				exit 1{:else if termState === 'success'}$ pnpm build<br />✔ done in 1.6s{:else}$ ready{/if}
		</div>
		<div class="term__actions">
			<Button
				variant="secondary"
				size="sm"
				onclick={runTerminal}
				disabled={termState === 'running'}
			>
				Run
			</Button>
			<Button
				variant="secondary"
				size="sm"
				onclick={failTerminal}
				disabled={termState === 'running'}
			>
				Fail
			</Button>
		</div>
	</div>
{/snippet}

{#snippet paneActionsControl(viewId: Id)}
	<PaneActionsMenu
		onSplit={(direction) => splitPane(viewId, direction)}
		paneMaximized={isMaximizedForView(config, viewId, 'pane')}
		tabMaximized={isMaximizedForView(config, viewId, 'tab')}
		onTogglePaneMaximize={() => framePane(viewId)}
		onToggleTabMaximize={() => frameTab(viewId)}
		onPin={() => pinView(viewId)}
		isGroup={Boolean(views.get(viewId)?.isGroup)}
		onUngroup={() => ungroupView(viewId)}
	/>
{/snippet}

{#snippet workspaceBarChrome()}
	<WorkspaceBar
		barStyle={settings.workspaceBarStyle}
		dotInactiveColor={settings.workspaceDotInactiveColor}
		dotActiveColor={settings.workspaceDotActiveColor}
		dotInactiveOpacity={settings.workspaceDotInactiveOpacity}
		dotActiveOpacity={settings.workspaceDotActiveOpacity}
		dotShape={settings.workspaceDotShape}
		dotSize={settings.workspaceDotSize}
		dotActiveWidth={settings.workspaceDotActiveWidth}
		dotGap={settings.workspaceDotGap}
		dotsHoverActions={settings.workspaceDotsHoverActions}
		dotsAutoHide={settings.workspaceDotsAutoHide}
		workspaces={workspaceState.workspaces}
		activeIndex={workspaceState.activeIndex}
		onSelect={selectWorkspace}
		onAdd={addWorkspace}
		onClose={closeWorkspace}
		onRename={renameWorkspace}
		onReorder={reorderWorkspaces}
		onSetIcon={setWorkspaceIcon}
		onOpenDesktopSettings={settings.workspaceBarStyle === 'dots' ? openDesktopSettings : undefined}
	/>
{/snippet}

{#snippet shellSidebarToggle(side: 'left' | 'right')}
	{@const isLeft = side === 'left'}
	{@const open = isLeft ? settings.showLeftSidebar : settings.showRightSidebar}
	<Button
		variant="ghost"
		size="icon-sm"
		class="demo-bar__action demo-shell-toggle"
		title={isLeft ? 'Toggle left sidebar' : 'Toggle right sidebar'}
		aria-label={isLeft ? 'Toggle left sidebar' : 'Toggle right sidebar'}
		aria-pressed={open}
		aria-controls={isLeft ? 'demo-sidebar-left' : 'demo-sidebar-right'}
		onclick={() => toggleSidebar(side)}
	>
		{#if isLeft}
			<Icon name="panel-left" size={12} strokeWidth={2} />
		{:else}
			<Icon name="panel-right" size={12} strokeWidth={2} />
		{/if}
	</Button>
{/snippet}

{#snippet statusTray()}
	<Tooltip.Provider>
		<div class="demo-bar__status-tray-actions">
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="icon-sm"
							class="demo-bar__action demo-pin-toggle{pinOverlay.open ? ' demo-pin-toggle--active' : ''}"
							aria-label="Pinned overlay"
							aria-pressed={pinOverlay.open}
							disabled={pinOverlay.tabs.length === 0}
							onclick={() => {
								if (pinOverlay.tabs.length > 0) pinOverlay.open = !pinOverlay.open;
							}}
						>
							<Icon name="pin" size={12} strokeWidth={2} />
							{#if pinOverlay.tabs.length > 0}
								<span class="demo-pin-count">{pinOverlay.tabs.length}</span>
							{/if}
						</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>
					Pinned overlay
					<Kbd>⌥ /</Kbd>
				</Tooltip.Content>
			</Tooltip.Root>
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="icon-sm"
							class="demo-bar__action"
							aria-label="Command palette"
							onclick={() => demoChrome.openCommandPalette()}
						>
							<Icon name="search" size={12} strokeWidth={2} />
						</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>
					Command palette
					{#if chordLabel('commandPalette.toggle')}<Kbd>{chordLabel('commandPalette.toggle')}</Kbd
						>{/if}
				</Tooltip.Content>
			</Tooltip.Root>
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="icon-sm"
							class="demo-bar__action"
							aria-label="Settings"
							onclick={() => (settingsOpen = true)}
						>
							<Icon name="settings" size={12} strokeWidth={2} />
						</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>
					Settings
					{#if chordLabel('settings.open')}<Kbd>{chordLabel('settings.open')}</Kbd>{/if}
				</Tooltip.Content>
			</Tooltip.Root>
		</div>
	</Tooltip.Provider>
{/snippet}

<svelte:window onkeydown={handlePinShortcuts} />

<div
	class="demo-root"
	class:demo-root--resizing-sidebar={activeSidebarResize !== null}
	bind:this={demoRoot}
	data-style={settings.style}
	data-surface="flush"
	data-hl-inset-layers={settings.brandInsetLayers ? 'true' : undefined}
	data-hl-material={settings.surfaceMaterial}
	data-hl-backdrop={settings.baseBackdrop}
	style:--hl-local-accent={settings.accent}
	style:--hl-accent={settings.accent}
	style:--hl-pad="{settings.pad}px"
	style:--hl-radius="{settings.radius}px"
	style:--hl-tab-gap="{settings.tabGap}px"
	style:--hl-tab-h="{settings.tabH}px"
	style:--hl-toolbar-h="{settings.toolbarH}px"
	style:--hl-status-h="calc({settings.tabH}px + 1px)"
	style:--hl-glass-blur="{settings.glassBlur}px"
	style:--hl-glass-saturate="{settings.glassSaturate}%"
	style:--hl-glass-contrast="{settings.glassContrast}%"
	style:--hl-glass-scrim="{settings.glassScrim}%"
	style:--hl-base-image={settings.baseBackdrop === 'custom' && settings.baseImageUrl.trim()
		? `url("${settings.baseImageUrl.trim().replaceAll('"', '\\"')}")`
		: undefined}
	style:--hl-dim-opacity={settings.dimHoverOpacity}
	style:--hl-pane-inactive-tab-edge={settings.inactivePaneTabEdge}
	style:--hl-pane-inactive-surface-mix="{settings.inactivePaneSurfaceMix}%"
	style:--hl-pane-inactive-brightness={settings.inactivePaneBrightness}
	style:--demo-sidebar-left-w="{settings.leftSidebarWidth}px"
	style:--demo-sidebar-right-w="{settings.rightSidebarWidth}px"
>
	<div class="demo-frame">
		<header
			class="demo-bar demo-bar--status"
			class:demo-bar--clock-center={settings.topBarClockPosition === 'center'}
			inert={chooserOpen}
		>
			<div class="demo-bar__leading">
				{#if settings.showTopBarLogo}
					<span class="demo-bar__logo" title="Turtle Labs">
						<svg viewBox="0 0 800 800" aria-hidden="true">
							<path
								d="M373.362 226.643C388.087 211.919 411.96 211.919 426.684 226.643L573.37 373.324C588.094 388.047 588.094 411.92 573.37 426.644L426.684 573.324C411.96 588.048 388.087 588.048 373.362 573.324L226.677 426.644C211.952 411.92 211.952 388.047 226.677 373.324L373.362 226.643Z"
							/>
							<path
								d="M586.659 513.282C594.021 505.921 605.957 505.921 613.319 513.282L686.66 586.621C694.022 593.983 694.022 605.919 686.66 613.28L613.319 686.619C605.957 693.981 594.021 693.981 586.659 686.619L513.318 613.28C505.956 605.919 505.956 593.983 513.318 586.621L586.659 513.282Z"
							/>
							<path
								d="M286.502 586.454C293.958 593.909 293.958 605.997 286.502 613.453L213.501 686.452C206.045 693.907 193.957 693.907 186.501 686.452L113.5 613.453C106.044 605.997 106.044 593.909 113.5 586.454L186.501 513.455C193.957 506 206.045 506 213.501 513.455L286.502 586.454Z"
							/>
							<path
								d="M406.524 93.4982C402.934 97.088 397.113 97.088 393.523 93.4982L356.523 56.499C352.933 52.9092 352.933 47.089 356.523 43.4992L393.523 6.50002C397.113 2.91025 402.934 2.91025 406.524 6.50003L443.524 43.4992C447.114 47.089 447.114 52.9092 443.524 56.499L406.524 93.4982Z"
							/>
							<path
								d="M186.502 113.498C193.958 106.042 206.047 106.042 213.503 113.498L286.503 186.496C293.959 193.952 293.959 206.04 286.503 213.496L213.503 286.494C206.047 293.95 193.958 293.95 186.502 286.494L113.501 213.496C106.046 206.04 106.046 193.952 113.501 186.496L186.502 113.498Z"
							/>
							<path
								d="M686.499 186.483C693.955 193.939 693.955 206.027 686.499 213.482L613.499 286.481C606.043 293.937 593.954 293.937 586.498 286.481L513.497 213.482C506.041 206.027 506.041 193.939 513.497 186.483L586.498 113.484C593.954 106.029 606.043 106.029 613.499 113.484L686.499 186.483Z"
							/>
							<path
								d="M356.689 756.666C353.008 752.985 353.008 747.017 356.689 743.336L393.359 706.667C397.04 702.986 403.009 702.986 406.69 706.667L443.36 743.336C447.041 747.017 447.041 752.985 443.36 756.666L406.69 793.335C403.009 797.016 397.04 797.016 393.359 793.335L356.689 756.666Z"
							/>
						</svg>
					</span>
				{/if}
				{@render shellSidebarToggle('left')}
				{@render workspaceBarChrome()}
			</div>
			{#if settings.topBarClockPosition === 'center'}
				<div class="demo-bar__clock-center">
					<time class="demo-bar__clock demo-bar__clock--center" datetime={clockNow.toISOString()}
						>{clockLabel}</time
					>
				</div>
			{/if}
			<div class="demo-bar__status-tray">
				{@render statusTray()}
				{#if settings.topBarClockPosition !== 'center'}
					<time class="demo-bar__clock" datetime={clockNow.toISOString()}>{clockLabel}</time>
				{/if}
				{@render shellSidebarToggle('right')}
			</div>
		</header>

		<div class="demo-shell">
			<aside
				id="demo-sidebar-left"
				class="demo-sidebar demo-sidebar--left"
				class:demo-sidebar--open={settings.showLeftSidebar}
				aria-label="Left sidebar"
				aria-hidden={settings.showLeftSidebar ? undefined : 'true'}
				inert={chooserOpen}
			>
				<header class="demo-sidebar__header">Navigator</header>
				<div class="demo-sidebar__body" tabindex="-1">
					<p class="demo-sidebar__placeholder">Left shell slot — trees, files, agents.</p>
				</div>
			</aside>

			{#if settings.showLeftSidebar}
				<div
					class="demo-sidebar-resizer demo-sidebar-resizer--left"
					class:demo-sidebar-resizer--active={activeSidebarResize === 'left'}
					inert={chooserOpen}
				>
					<span
						class="demo-sidebar-resizer__handle"
						role="slider"
						tabindex="0"
						aria-label="Resize left sidebar"
						aria-orientation="vertical"
						aria-valuemin={SIDEBAR_MIN_WIDTH}
						aria-valuemax={SIDEBAR_MAX_WIDTH}
						aria-valuenow={settings.leftSidebarWidth}
						onpointerdown={(event) => startSidebarResize(event, 'left')}
						ondblclick={() => resetSidebarWidth('left')}
						onkeydown={(event) => handleSidebarResizeKey(event, 'left')}
					></span>
				</div>
			{/if}

			<div class="demo-layout">
				<div class="ws-track" style:transform="translateX(-{workspaceState.activeIndex * 100}%)">
					{#each workspaceState.workspaces as ws, index (ws.id)}
						{@const isActiveWs = index === workspaceState.activeIndex}
						<div
							id="ws-panel-{ws.id}"
							role="tabpanel"
							aria-labelledby="ws-tab-{ws.id}"
							class="ws-layer"
							class:ws-layer--active={isActiveWs}
							inert={!isActiveWs}
							aria-hidden={isActiveWs ? undefined : 'true'}
						>
							{#if isWorkspaceProjectionPending(ws)}
								<CompositorProjectionChooser
									onConfirm={confirmWorkspaceProjection}
									onCancel={cancelPendingWorkspace}
								/>
							{:else if ws.compositorMode === 'floating'}
								<FloatingDesktopHost
									frameOrder={ws.frameOrder ?? []}
									frames={ws.frames ?? {}}
									focusedFrameId={ws.focusedFrameId ?? null}
									{views}
									groupLayouts={ws.groupLayouts}
									highlightFocusedPane={settings.highlightFocusedPane}
									surface="flush"
									cardContentInset={false}
									insetHierarchy={settings.insetHierarchy}
									keepAlive={settings.keepAlive}
									tabCycleButtons={settings.tabCycleButtons}
									hideTabBar={settings.hideTabBar}
									disableDragAndDrop={settings.disableDragAndDrop ||
										ws.compositorMode === 'floating'}
									disableResizeSplits={settings.disableResizeSplits}
									minWidthRatio={settings.minWidthRatio}
									minHeightRatio={settings.minHeightRatio}
									maxDepth={settings.maxDepth}
									singleTabFullWidth={settings.singleTabFullWidth}
									collapseInactiveTabs={settings.collapseInactiveTabs}
									onFocusFrame={floatingFocusFrame}
									onMoveFrame={floatingMoveFrame}
									onToggleHostMaximize={floatingToggleHostMax}
									onSplitPane={floatingSplitPane}
									onToggleTabMaximize={floatingToggleTabMax}
									onTogglePaneMaximize={floatingTogglePaneMax}
									onCloseTab={floatingCloseTab}
									onAddTab={floatingAddTab}
									onRenameTab={handleRenameTab}
									onActivateTab={floatingActivateTab}
									onOpenEditor={floatingOpenEditor}
									onOpenTerminal={floatingOpenTerminal}
									onOpenNote={floatingOpenNote}
									onOpenGroup={floatingOpenGroup}
								/>
							{:else}
								<HorizonLayout
									bind:config={ws.config}
									bind:activeView={ws.activeView}
									{views}
									groupLayouts={ws.groupLayouts}
									onCycleTab={(_tg, delta) => layoutHandle.selectAdjacentTab(delta)}
									surface="flush"
									cardContentInset={false}
									insetHierarchy={settings.insetHierarchy}
									tabgroupControls={[paneActionsControl]}
									activeTabControls={[]}
									onCloseTab={closePane}
									onCloseGroup={closeTabGroup}
									onAddTab={handleAddTab}
									onRenameTab={handleRenameTab}
									keepAlive={settings.keepAlive}
									tabCycleButtons={settings.tabCycleButtons}
									fullWidthTabs={settings.fullWidthTabs}
									singleTabFullWidth={settings.singleTabFullWidth}
									collapseInactiveTabs={settings.collapseInactiveTabs}
									disableResizeSplits={settings.disableResizeSplits}
									disableDragAndDrop={settings.disableDragAndDrop}
									hideTabBar={settings.hideTabBar}
									minWidthRatio={settings.minWidthRatio}
									minHeightRatio={settings.minHeightRatio}
									maxDepth={settings.maxDepth}
									dimOtherPanes={settings.dimOtherPanes}
									paneFocusChrome={settings.highlightFocusedPane}
									motion={effectiveMotion}
									keyboardEnabled={isActiveWs}
								/>
							{/if}
						</div>
					{/each}
				</div>
			</div>

			{#if settings.showRightSidebar}
				<div
					class="demo-sidebar-resizer demo-sidebar-resizer--right"
					class:demo-sidebar-resizer--active={activeSidebarResize === 'right'}
					inert={chooserOpen}
				>
					<span
						class="demo-sidebar-resizer__handle"
						role="slider"
						tabindex="0"
						aria-label="Resize right sidebar"
						aria-orientation="vertical"
						aria-valuemin={SIDEBAR_MIN_WIDTH}
						aria-valuemax={SIDEBAR_MAX_WIDTH}
						aria-valuenow={settings.rightSidebarWidth}
						onpointerdown={(event) => startSidebarResize(event, 'right')}
						ondblclick={() => resetSidebarWidth('right')}
						onkeydown={(event) => handleSidebarResizeKey(event, 'right')}
					></span>
				</div>
			{/if}

			<aside
				id="demo-sidebar-right"
				class="demo-sidebar demo-sidebar--right"
				class:demo-sidebar--open={settings.showRightSidebar}
				aria-label="Right sidebar"
				aria-hidden={settings.showRightSidebar ? undefined : 'true'}
				inert={chooserOpen}
			>
				<header class="demo-sidebar__header">Inspector</header>
				<div class="demo-sidebar__body">
					<p class="demo-sidebar__placeholder">Right shell slot — properties, outline, chat.</p>
				</div>
			</aside>

			<PinOverlay
				tabs={pinOverlay.tabs}
				activeTab={pinOverlay.activeTab}
				open={pinOverlay.open}
				chassis={pinOverlay.chassis}
				dockWidth={pinOverlay.dockWidth}
				{views}
				onSelectTab={(id) => (pinOverlay.activeTab = id)}
				onUnpinTab={unpinView}
				onCloseTab={closePinnedView}
				onToggleChassis={() => {
					pinOverlay.chassis = pinOverlay.chassis === 'modal' ? 'dock' : 'modal';
					pinOverlay.open = true;
				}}
				onHide={() => (pinOverlay.open = false)}
				onResizeDock={(w) => (pinOverlay.dockWidth = w)}
			/>
		</div>
	</div>
</div>

<SettingsModal open={settingsOpen} onClose={() => (settingsOpen = false)} actions={catalog} />
<WorkspaceDesktopModal
	open={desktopSettingsOpen}
	workspace={activeWorkspace}
	canCloseDesktop={workspaceState.workspaces.length > 1}
	onClose={() => (desktopSettingsOpen = false)}
	onRename={(name) => renameWorkspace(workspaceState.activeIndex, name)}
	onSetIcon={(icon) => setWorkspaceIcon(workspaceState.activeIndex, icon)}
	onApplyProjection={(mode, preset) => {
		applyProjectionToWorkspace(activeWorkspace, mode, preset);
	}}
	onResetLayout={() => resetWorkspaceLayout(workspaceState.activeIndex)}
	onDuplicate={() => duplicateWorkspace(workspaceState.activeIndex)}
	onCloseDesktop={() => {
		closeActiveWorkspace();
		desktopSettingsOpen = false;
	}}
/>

<CommandPalette
	actions={catalog}
	activeThemePresetId={settings.themePresetId}
	onRunAction={runPaletteAction}
	onApplyTheme={applyThemePreset}
/>

<style>
	:global(body) {
		margin: 0;
		background: var(--hl-layer-0, #000000);
		color: var(--hl-fg);
		font-family:
			ui-sans-serif,
			system-ui,
			-apple-system,
			sans-serif;
	}

	.demo-root {
		position: fixed;
		inset: 0;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		padding: 0;
		background-color: var(--hl-layer-0, #000000);
		background-image: var(--hl-base-image, none);
		background-size: cover;
		background-position: center;
		background-repeat: no-repeat;
		color: var(--hl-fg);
		--demo-chrome-bg: var(--hl-layer-0, #000000);
		--hl-status-bg: var(--demo-chrome-bg);
		--hl-status-fg: color-mix(in srgb, var(--hl-fg) 88%, var(--hl-muted));
		--demo-chrome-fg: var(--hl-status-fg);
		--demo-sidebar-bg: var(--hl-layer-2);
		--demo-sidebar-border: var(--hl-border-layer-2, var(--hl-frame));
		--demo-card-radius: var(--hl-radius-layer-1, max(var(--hl-radius, 3px), 8px));
		--demo-sidebar-radius: var(--hl-radius-layer-2, calc(var(--hl-radius, 3px) + 3px));
	}

	.demo-frame {
		flex: 1 1 auto;
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		background: transparent;
		border: none;
		border-radius: 0;
	}

	.demo-bar {
		position: relative;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: var(--hl-tab-gap);
		flex-shrink: 0;
		min-height: calc(var(--hl-tab-h, 28px) + var(--hl-pad));
		padding: var(--hl-pad) var(--hl-pad) 0;
		background: transparent;
		color: var(--demo-chrome-fg, var(--hl-status-fg));
		border-bottom: none;
		font-size: 0.74rem;
		box-sizing: border-box;
		width: 100%;
		overflow-x: auto;
		overflow-y: visible;
	}

	.demo-bar--status {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
	}

	.demo-bar--status.demo-bar--clock-center {
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
	}

	.demo-bar--clock-center .demo-bar__leading {
		grid-column: 1;
	}

	.demo-bar--clock-center .demo-bar__clock-center {
		grid-column: 2;
		justify-self: center;
	}

	.demo-bar--clock-center .demo-bar__status-tray {
		grid-column: 3;
		justify-self: end;
	}

	.demo-bar__clock-center {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		pointer-events: none;
	}

	.demo-bar__clock--center {
		margin: 0;
		padding: 0 0.25rem;
		border-left: none;
	}

	.demo-bar__leading {
		display: flex;
		align-items: center;
		gap: var(--hl-tab-gap);
		min-width: 0;
		overflow: hidden;
	}

	.demo-bar__status-tray {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--hl-tab-gap);
		flex-shrink: 0;
	}

	.demo-bar__status-tray-actions {
		display: flex;
		align-items: center;
		gap: var(--hl-tab-gap);
	}

	.demo-bar__clock {
		display: inline-flex;
		align-items: center;
		height: var(--hl-tab-h, 28px);
		padding: 0 var(--hl-pad);
		margin: 0;
		border: 1px solid var(--hl-border-subtle);
		border-radius: var(--hl-radius);
		background: var(--hl-layer-3-muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		color: var(--hl-muted);
		box-sizing: border-box;
	}

	.demo-bar__clock.demo-bar__clock--center {
		margin-left: 0;
		padding: 0 var(--hl-pad);
		border-left: 1px solid var(--hl-border-subtle);
	}

	:global(.demo-bar__action) {
		flex-shrink: 0;
		width: var(--hl-tab-h, 28px) !important;
		height: var(--hl-tab-h, 28px) !important;
		padding: 0 !important;
		border: 1px solid var(--hl-border-subtle) !important;
		border-radius: var(--hl-radius) !important;
		background: var(--hl-layer-3-muted) !important;
		color: var(--hl-muted) !important;
		box-shadow: none !important;
	}

	:global(.demo-bar__action:hover) {
		border-color: var(--hl-border-hover) !important;
		background: var(--hl-layer-3-hover) !important;
		color: var(--hl-fg) !important;
	}

	:global(.demo-bar__action[aria-pressed='true']) {
		border-color: var(--hl-border-hover) !important;
		background: var(--hl-layer-3) !important;
		color: var(--hl-fg) !important;
	}

	:global(.demo-bar__action:focus-visible) {
		outline: 2px solid var(--hl-local-accent);
		outline-offset: 1px;
	}

	:global(.demo-shell-toggle) {
		flex-shrink: 0;
	}

	.demo-shell {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: row;
		align-items: stretch;
		/* .horizon-layout already insets its panes by one --hl-pad; a gap here would stack. */
		gap: 0;
		padding: 0;
		background: transparent;
		overflow: hidden;
	}

	.demo-sidebar {
		flex: 0 0 auto;
		width: 0;
		min-width: 0;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		margin: 0;
		background: var(--demo-sidebar-bg);
		border: 0 solid transparent;
		border-radius: var(--demo-sidebar-radius);
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.28);
		opacity: 0;
		pointer-events: none;
		transition:
			width var(--hl-motion-dur, 150ms) var(--hl-motion-ease, ease),
			margin var(--hl-motion-dur, 150ms) var(--hl-motion-ease, ease),
			opacity var(--hl-motion-dur, 150ms) var(--hl-motion-ease, ease),
			border-width var(--hl-motion-dur, 150ms) var(--hl-motion-ease, ease),
			border-color var(--hl-motion-dur, 150ms) var(--hl-motion-ease, ease);
	}

	.demo-root[data-hl-inset-layers='true'] .demo-sidebar {
		box-shadow: none;
	}

	.demo-sidebar--left.demo-sidebar--open {
		width: var(--demo-sidebar-left-w, 260px);
		margin: var(--hl-pad) 0 var(--hl-pad) var(--hl-pad);
		border-width: 1px;
		border-color: var(--demo-sidebar-border);
		opacity: 1;
		pointer-events: auto;
	}

	.demo-sidebar--right.demo-sidebar--open {
		width: var(--demo-sidebar-right-w, 260px);
		margin: var(--hl-pad) var(--hl-pad) var(--hl-pad) 0;
		border-width: 1px;
		border-color: var(--demo-sidebar-border);
		opacity: 1;
		pointer-events: auto;
	}

	.demo-sidebar-resizer {
		flex: 0 0 0;
		position: relative;
		align-self: stretch;
		z-index: 20;
	}

	.demo-sidebar-resizer__handle {
		position: absolute;
		top: 0;
		bottom: 0;
		/* Centered in the gutter, which sits on the workspace side of the resizer. */
		left: calc(var(--hl-pad) / 2 - 5px);
		width: 10px;
		cursor: col-resize;
		touch-action: none;
		outline: none;
	}

	.demo-sidebar-resizer--right .demo-sidebar-resizer__handle {
		left: calc(var(--hl-pad) / -2 - 5px);
	}

	.demo-sidebar-resizer__handle::before {
		content: '';
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		width: 2px;
		height: calc(100% - 16px);
		border-radius: 100vmax;
		background: var(--hl-local-accent);
		opacity: 0;
		transition: opacity 100ms ease;
	}

	.demo-sidebar-resizer__handle:hover::before,
	.demo-sidebar-resizer--active .demo-sidebar-resizer__handle::before,
	.demo-sidebar-resizer__handle:focus-visible::before {
		opacity: 1;
	}

	.demo-root--resizing-sidebar .demo-sidebar {
		transition: none;
	}

	.demo-sidebar__header {
		flex-shrink: 0;
		height: var(--hl-status-h, 26px);
		padding: 0 calc(var(--hl-pad) + 2px);
		display: flex;
		align-items: center;
		font-size: 0.68rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--hl-muted);
		border-bottom: 1px solid color-mix(in srgb, var(--hl-frame) 65%, transparent);
	}

	.demo-sidebar__body {
		flex: 1;
		min-height: 0;
		overflow: auto;
		padding: var(--hl-pad);
	}

	.demo-sidebar__placeholder {
		margin: 0;
		font-size: 0.72rem;
		line-height: 1.45;
		color: var(--hl-muted);
	}

	.demo-bar__logo {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 18px;
		height: var(--hl-tab-h, 28px);
		flex-shrink: 0;
	}

	.demo-bar__logo svg {
		display: block;
		width: 18px;
		height: 18px;
		fill: var(--hl-fg);
	}

	.demo-layout {
		flex: 1 1 auto;
		min-width: 0;
		min-height: 0;
		position: relative;
		z-index: 1;
		overflow: hidden;
		border: none;
		border-radius: 0;
		background: transparent;
		margin-top: 0;
	}

	.demo-layout :global(> .ws-track > .ws-layer > .horizon-layout) {
		background: transparent;
	}

	/* All workspaces are mounted side by side; switching slides the track. */
	.ws-track {
		display: flex;
		width: 100%;
		height: 100%;
		will-change: transform;
		transition: transform var(--hl-motion-dur, 220ms)
			var(--hl-motion-ease, cubic-bezier(0.4, 0, 0.2, 1));
	}

	:global([data-motion='none']) .ws-track,
	:global([data-motion='reduced']) .ws-track {
		transition-duration: 120ms;
	}

	:global([data-motion='none']) .ws-track {
		transition: none;
	}

	.ws-layer {
		flex: 0 0 100%;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		position: relative;
	}

	:global(.demo-layout .pt-ico) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		color: var(--hl-local-accent);
	}

	:global(.demo-layout .pt-ico svg) {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	:global(.horizon-layout-tabgroup__tab-icon svg) {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	:global(.demo-pin-toggle) {
		position: relative;
		width: auto;
		min-width: var(--hl-tab-h);
		padding-inline: 5px;
		gap: 3px;
	}

	:global(.demo-pin-toggle--active) {
		color: var(--hl-local-accent);
	}

	.demo-pin-count {
		font-size: 0.625rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}

	/* Terminal demo pane (content-driven tab state) */
	.term {
		display: flex;
		flex-direction: column;
		gap: 0.625rem;
		padding: 0.75rem 1rem;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.72rem;
	}

	.term__status {
		color: var(--hl-muted);
	}

	.term__log {
		color: var(--hl-fg);
		line-height: 1.5;
	}

	.term__actions {
		display: flex;
		gap: 0.4rem;
	}
</style>
