<script lang="ts">
	import type { Id, KeyboardControl, Motion, TabGroupConfig, View } from './types.ts';
	import {
		computeTabFlipDeltas,
		GHOST_CLEANUP_GRACE_MS,
		type MotionCause,
		programmaticScrollBehavior,
		shouldAnimateTab,
		TAB_DURATION_MS,
		TAB_EXIT_DURATION_MS
	} from './motion.ts';
	import { onDestroy, tick, untrack, type Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { getModifier } from './internal-utils.ts';
	import { SvelteSet, type SvelteMap } from 'svelte/reactivity';
	import type { DropSide, DropTarget } from './internal-types.ts';
	import Icon from './icons/Icon.svelte';

	let {
		config = $bindable(),
		views,
		disableDrag,
		isDragging,
		onStartTabDrag,
		onHoverEnter,
		onHoverExit,
		canDrop,
		remainingDepth,
		hideTabBar,
		controls,
		activeTabControls = [],
		keyboardControls,
		baseClass,
		onAddTab,
		paneToolbar,
		keepAlive = false,
		tabCycleButtons = false,
		singleTabFullWidth = false,
		collapseInactiveTabs = false,
		onRenameTab,
		toolbarStart,
		toolbarEnd,
		onCloseTab,
		onActivate,
		onCycleTab,
		paneFocused = false,
		motion = 'full',
		inlinePaneChrome = true,
		paneId,
		layoutUid,
		renderContent = true,
		renderDropZones = true,
		mountedViewIds,
		paneStyle,
		paneHovered,
		onPaneHover,
		onPointerTabDragStart,
		draggingTabIds,
		onCloseGroup,
		paneShaking = false
	}: {
		config: TabGroupConfig;
		views: SvelteMap<Id, View>;
		disableDrag: boolean;
		isDragging: boolean;
		onStartTabDrag: (event: DragEvent, tabGroup: TabGroupConfig, tabIds: Id[]) => void;
		onHoverEnter: (tabGroup: TabGroupConfig, target: DropTarget) => void;
		onHoverExit: (tabGroup: TabGroupConfig) => void;
		canDrop: (tabGroup: TabGroupConfig, target: DropTarget) => boolean;
		remainingDepth: number;
		hideTabBar: boolean;
		controls: Snippet<[Id]>[];
		/** Snippets on the active tab only (e.g. tab fullscreen), before the close button. */
		activeTabControls?: Snippet<[Id]>[];
		keyboardControls: KeyboardControl<TabGroupConfig>[];
		baseClass: string;
		onAddTab?: (tabGroup: TabGroupConfig) => void;
		paneToolbar?: Snippet<[Id]>;
		/** Keep visited tabs mounted (hidden) so their state survives switches. */
		keepAlive?: boolean;
		/** Show prev/next cycle buttons when the group has more than one tab. */
		tabCycleButtons?: boolean;
		/** When true, a lone tab stretches across the tab bar (`data-hl-single-tab`). */
		singleTabFullWidth?: boolean;
		/** Collapse inactive tabs to an icon chip; the active tab keeps the title. */
		collapseInactiveTabs?: boolean;
		/** Enables double-click inline rename; called with the committed title. */
		onRenameTab?: (tabId: Id, title: string) => void;
		/** Content rendered at the start (left) of the pane toolbar. */
		toolbarStart?: Snippet<[Id]>;
		/** Content rendered at the end (right) of the pane toolbar. */
		toolbarEnd?: Snippet<[Id]>;
		/** When provided, each tab gets a built-in close button. */
		onCloseTab?: (viewId: Id, cause?: MotionCause) => void;
		/** Fired when the pane is hovered or focused; used for active-pane tracking. */
		onActivate?: (tabGroup: TabGroupConfig) => void;
		/** Optional callback for next/prev tab cycling (supports group drilling). */
		onCycleTab?: (tabGroup: TabGroupConfig, delta: -1 | 1) => void;
		/** Whether this pane owns the global `activeView` (accent tab chrome). */
		paneFocused?: boolean;
		/** Effective motion tier (ADR-0006); drives programmatic scroll. */
		motion?: Motion;
		/** When false, split/fullscreen/close render in `toolbarEnd` instead of on tabs / tab bar. */
		inlinePaneChrome?: boolean;
		/** Stable pane id (ADR-0009) used for flat-stage ARIA ids and data attributes. */
		paneId?: Id;
		/** Owning layout uid prefix so flat #view-layer panels pair with tabs reliably. */
		layoutUid?: string;
		/** When false, omit inline tabpanel bodies (rendered in #view-layer instead). */
		renderContent?: boolean;
		/** When false, omit inline split drop zones (rendered in drag overlay layer instead). */
		renderDropZones?: boolean;
		/** Optional set of currently mounted view ids for accurate `aria-controls`. */
		mountedViewIds?: ReadonlySet<Id>;
		/** Optional inline style string for absolute flat-stage positioning. */
		paneStyle?: string;
		/** Whether this pane is currently hovered in the flat stage. */
		paneHovered?: boolean;
		/** Fired on pointerenter with `paneId` for flat-stage hover tracking. */
		onPaneHover?: (paneId: Id | undefined) => void;
		/** Flat-stage pointer-event drag starter (ADR-0010). Disables HTML5 drag when set. */
		onPointerTabDragStart?: (
			event: PointerEvent,
			tabGroup: TabGroupConfig,
			tabIds: Id[],
			mode: 'tab' | 'group',
			targetEl: HTMLElement
		) => void;
		/** Source tab IDs currently being pointer-dragged (dimmed in place without splicing). */
		draggingTabIds?: ReadonlySet<Id>;
		/** Optional handler to close this entire pane / tab group. */
		onCloseGroup?: (tabGroup: TabGroupConfig) => void;
		/** When true, briefly flashes a danger border + shake (min-size split rejection). */
		paneShaking?: boolean;
	} = $props();

	const tabGroupUid = $props.id();
	const effectiveUid = $derived(layoutUid && paneId ? `${layoutUid}-${paneId}` : tabGroupUid);
	let paneEnter = $state(true);
	const tabEnterMarks = new SvelteSet<Id>();
	const knownTabIds = new SvelteSet<Id>();
	let tabsSeeded = false;

	$effect(() => {
		const tabSet = new Set(config.tabs);
		const isFlat = Boolean(onPointerTabDragStart);
		for (const id of config.tabs) {
			if (!knownTabIds.has(id)) {
				knownTabIds.add(id);
				// In flat mode, skip entrance animation on initial mount so the page settles quietly (TRL-20).
				if (!isFlat || tabsSeeded) {
					tabEnterMarks.add(id);
				}
			}
		}
		for (const id of knownTabIds) {
			if (!tabSet.has(id)) {
				knownTabIds.delete(id);
				tabEnterMarks.delete(id);
			}
		}
		tabsSeeded = true;
	});

	function onPaneEnterAnimationEnd(event: AnimationEvent) {
		if (event.target !== event.currentTarget) return;
		if (event.animationName === 'hl-pane-in') paneEnter = false;
	}

	function onTabEnterAnimationEnd(tabId: Id, event: AnimationEvent) {
		if (event.animationName === 'hl-tab-in' || event.animationName === 'hl-tab-card-in') {
			tabEnterMarks.delete(tabId);
		}
	}

	// Closing tab exit clones & sibling FLIP (TRL-20)
	type ClosingTabClone = {
		key: number;
		left: number;
		top: number;
		width: number;
		height: number;
		title: string;
		isActive: boolean;
		wasFocused: boolean;
		leaving: boolean;
	};

	let tabsViewportEl = $state<HTMLElement | null>(null);
	let closingTabs = $state<ClosingTabClone[]>([]);
	let closingTabSeq = 0;
	const closingTabTimers = new Map<number, ReturnType<typeof setTimeout>>();
	const flipCleanupTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

	function removeClosingTabClone(key: number) {
		const timer = closingTabTimers.get(key);
		if (timer) {
			clearTimeout(timer);
			closingTabTimers.delete(key);
		}
		if (closingTabs.some((c) => c.key === key)) {
			closingTabs = closingTabs.filter((c) => c.key !== key);
		}
	}

	function snapshotTabLefts(): Map<Id, number> {
		const map = new Map<Id, number>();
		if (!tabsEl) return map;
		tabsEl.querySelectorAll<HTMLElement>(`.${baseClass}__tab`).forEach((node) => {
			const vid = node.dataset['viewId'];
			if (vid) map.set(vid, node.getBoundingClientRect().left);
		});
		return map;
	}

	function runSiblingTabFlip(oldLefts: ReadonlyMap<Id, number>) {
		if (!tabsEl || oldLefts.size === 0 || !shouldAnimateTab(motion)) return;
		const nextLefts = snapshotTabLefts();
		const deltas = computeTabFlipDeltas(oldLefts, nextLefts);
		if (deltas.size === 0) return;

		tabsEl.querySelectorAll<HTMLElement>(`.${baseClass}__tab`).forEach((node) => {
			const vid = node.dataset['viewId'];
			if (!vid) return;
			const dx = deltas.get(vid);
			if (dx === undefined) return;
			const prevTimer = flipCleanupTimers.get(node);
			if (prevTimer) {
				clearTimeout(prevTimer);
				flipCleanupTimers.delete(node);
			}
			node.style.transition = 'none';
			node.style.transform = `translateX(${dx.toFixed(2)}px)`;
			requestAnimationFrame(() => {
				node.style.transition = `transform ${TAB_DURATION_MS}ms var(--hl-ease-tab)`;
				node.style.transform = 'translateX(0)';
				const timer = setTimeout(() => {
					node.style.transition = '';
					node.style.transform = '';
					flipCleanupTimers.delete(node);
				}, TAB_DURATION_MS + GHOST_CLEANUP_GRACE_MS);
				flipCleanupTimers.set(node, timer);
			});
		});
	}

	function spawnClosingTabClone(snap: Omit<ClosingTabClone, 'key' | 'leaving'>) {
		const key = ++closingTabSeq;
		closingTabs = [...closingTabs, { key, ...snap, leaving: false }];
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				closingTabs = closingTabs.map((c) => (c.key === key ? { ...c, leaving: true } : c));
			});
		});
		const timer = setTimeout(() => {
			removeClosingTabClone(key);
		}, TAB_EXIT_DURATION_MS + GHOST_CLEANUP_GRACE_MS);
		closingTabTimers.set(key, timer);
	}

	async function requestCloseTab(tabId: Id, cause: MotionCause) {
		if (!onCloseTab) return;
		const canAnimate =
			cause === 'pointer' &&
			Boolean(onPointerTabDragStart) &&
			shouldAnimateTab(motion) &&
			config.tabs.length > 1 &&
			tabsViewportEl !== null &&
			tabsEl !== null;
		if (!canAnimate) {
			onCloseTab(tabId, cause);
			return;
		}
		const prevLefts = snapshotTabLefts();
		const tabEl = tabsEl!.querySelector<HTMLElement>(
			`.${baseClass}__tab[data-view-id="${CSS.escape(tabId)}"]`
		);
		const vpRect = tabsViewportEl!.getBoundingClientRect();
		const tabRect = tabEl?.getBoundingClientRect();
		const isActive = config.tabs[config.activeTabIndex] === tabId;
		const cloneSnap =
			tabRect && tabRect.width > 0
				? {
						left: tabRect.left - vpRect.left,
						top: tabRect.top - vpRect.top,
						width: tabRect.width,
						height: tabRect.height,
						title: views.get(tabId)?.title ?? tabId,
						isActive,
						wasFocused: paneFocused
					}
				: null;

		onCloseTab(tabId, 'pointer');
		await tick();

		// Confirm-before-clone: skip if host canceled or refused the close.
		if (config.tabs.includes(tabId)) return;
		if (cloneSnap) spawnClosingTabClone(cloneSnap);
		runSiblingTabFlip(prevLefts);
		schedulePillSync(false);
	}

	// Track pointer-drag reorder/drop FLIP automatically when `draggingTabIds` clears
	let lastDragHadTabs = false;
	let lastOrderKey = '';
	let cachedTabLefts = new Map<Id, number>();

	$effect(() => {
		const orderKey = config.tabs.join('\0');
		const draggingNow = Boolean(draggingTabIds && draggingTabIds.size > 0);
		if (onPointerTabDragStart && shouldAnimateTab(motion)) {
			if (draggingNow && !lastDragHadTabs) {
				cachedTabLefts = snapshotTabLefts();
			} else if (lastDragHadTabs && !draggingNow && orderKey !== lastOrderKey) {
				const prev = cachedTabLefts;
				void tick().then(() => {
					runSiblingTabFlip(prev);
					schedulePillSync(false);
				});
			}
		}
		lastDragHadTabs = draggingNow;
		lastOrderKey = orderKey;
	});

	onDestroy(() => {
		for (const timer of closingTabTimers.values()) clearTimeout(timer);
		closingTabTimers.clear();
		for (const timer of flipCleanupTimers.values()) clearTimeout(timer);
		flipCleanupTimers.clear();
	});

	/** Tab-drag overlays (split drop zones, tab insert hints) — never when DnD is off. */
	const showDragChrome = $derived(isDragging && !disableDrag);

	// Tabs that have been active at least once. With `keepAlive`, each stays
	// mounted so its component state (scroll, inputs, editors) survives.
	const visitedTabs = new SvelteSet<Id>();
	$effect(() => {
		const activeTabId = config.tabs[config.activeTabIndex];
		if (activeTabId) visitedTabs.add(activeTabId);
		const tabSet = new Set(config.tabs);
		for (const id of visitedTabs) {
			if (!tabSet.has(id)) visitedTabs.delete(id);
		}
	});

	let rename = $state<{ tabId: Id; draft: string } | null>(null);
	let renameInput = $state<HTMLInputElement | null>(null);

	$effect(() => {
		if (rename && renameInput) {
			renameInput.focus({ preventScroll: true });
			renameInput.select();
		}
	});

	function handleKeyDown(event: KeyboardEvent) {
		const modifier = getModifier(event);
		if (!rename && modifier === null && config.tabs.length > 1) {
			let nextIndex: number | null = null;
			if (event.key === 'ArrowRight') {
				nextIndex = (config.activeTabIndex + 1) % config.tabs.length;
			} else if (event.key === 'ArrowLeft') {
				nextIndex = (config.activeTabIndex - 1 + config.tabs.length) % config.tabs.length;
			} else if (event.key === 'Home') {
				nextIndex = 0;
			} else if (event.key === 'End') {
				nextIndex = config.tabs.length - 1;
			}
			if (nextIndex !== null) {
				event.preventDefault();
				event.stopPropagation();
				config.activeTabIndex = nextIndex;
				onActivate?.(config);
				const tabEls = tabsEl?.querySelectorAll<HTMLElement>('[role="tab"]');
				tabEls?.[nextIndex]?.focus({ preventScroll: true });
				return;
			}
		}
		if (
			!rename &&
			modifier === null &&
			onCloseTab &&
			(event.key === 'Delete' || event.key === 'Backspace')
		) {
			const tabEl = (event.target as HTMLElement | null)?.closest?.('[role="tab"]');
			const tabId = tabEl?.getAttribute('data-view-id') as Id | null;
			const view = tabId ? views.get(tabId) : undefined;
			if (tabId && view?.closable !== false) {
				event.preventDefault();
				event.stopPropagation();
				void requestCloseTab(tabId, 'keyboard');
				return;
			}
		}
		for (const control of keyboardControls) {
			for (const shortcut of control.shortcuts) {
				if (modifier === (shortcut.modifier ?? null) && event.key === shortcut.key) {
					event.preventDefault();
					event.stopPropagation();
					control.action(config, event);
					return;
				}
			}
		}
	}

	function cycleAdjacentTab(delta: -1 | 1) {
		if (onCycleTab) {
			onCycleTab(config, delta);
			return;
		}
		const next = config.activeTabIndex + delta;
		if (next < 0 || next >= config.tabs.length) return;
		config.activeTabIndex = next;
	}

	function beginRename(tabId: Id) {
		if (!onRenameTab || config.locked) return;
		rename = { tabId, draft: views.get(tabId)?.title ?? '' };
	}

	function commitRename() {
		if (!rename) return;
		const { tabId, draft } = rename;
		rename = null;
		const trimmed = draft.trim();
		if (trimmed) onRenameTab?.(tabId, trimmed);
	}

	function cancelRename() {
		rename = null;
	}

	function handleTabActivateKey(event: KeyboardEvent, index: number) {
		if (rename) return;
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		config.activeTabIndex = index;
		onActivate?.(config);
	}

	function startTabDrag(event: DragEvent, tabIds: Id[]) {
		if (disableDrag || config.locked) {
			event.preventDefault();
			return;
		}
		if (!event.dataTransfer) return;
		event.stopPropagation();
		event.dataTransfer.dropEffect = 'move';
		const currentTarget = event.currentTarget as HTMLElement;
		event.dataTransfer.setDragImage(
			currentTarget,
			currentTarget.offsetWidth / 2,
			currentTarget.offsetHeight / 2
		);
		onStartTabDrag(event, config, tabIds);
	}

	// The dedicated `__tab-bar-drag` fill moves the whole group when dragged.
	function handleBarDragStart(event: DragEvent) {
		if (disableDrag || config.locked) return;
		startTabDrag(event, [...config.tabs]);
	}

	function handleAddTab(event: MouseEvent) {
		event.stopPropagation();
		const animateCreate = Boolean(onPointerTabDragStart) && shouldAnimateTab(motion);
		const prevLefts = animateCreate ? snapshotTabLefts() : null;
		const beforeCount = config.tabs.length;
		onAddTab?.(config);
		if (prevLefts) {
			void tick().then(() => {
				if (config.tabs.length > beforeCount) {
					runSiblingTabFlip(prevLefts);
					schedulePillSync(false);
				}
			});
		}
		(event.currentTarget as HTMLElement | null)?.dispatchEvent(
			new CustomEvent('hl-tab-add', {
				bubbles: true,
				composed: true,
				detail: { activeTabId: config.tabs[config.activeTabIndex] }
			})
		);
	}

	// Track which target (if any) we are currently hovering over and which config
	// object we reported to the parent, so we can reliably fire the exit callback
	// even if the component's config reference changes mid-drag.
	let hoverData: {
		target: DropTarget;
		reportedConfig: TabGroupConfig;
	} | null = $state(null);

	function handleHoverExit() {
		if (!hoverData) return;
		const reported = hoverData.reportedConfig;
		hoverData = null;
		onHoverExit(reported);
	}

	function handleHoverEnter(target: DropTarget) {
		if (!showDragChrome || !canDrop(config, target)) {
			handleHoverExit();
			return;
		}

		if (
			hoverData &&
			hoverData.reportedConfig === config &&
			hoverData.target.side === target.side &&
			hoverData.target.tabIndex === target.tabIndex
		) {
			return;
		}

		handleHoverExit();
		hoverData = { target, reportedConfig: config };
		onHoverEnter(config, target);
	}

	function handleDragOver(event: DragEvent, target: DropTarget) {
		event.preventDefault();
		event.stopPropagation();
		event.dataTransfer!.dropEffect = 'move';
		handleHoverEnter(target);
	}

	function handleDragLeave(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		handleHoverExit();
	}

	// Re-emit hover events if config or drag state changes while hovering,
	// so the parent always has up-to-date references.
	$effect(() => {
		void config;
		void showDragChrome;
		void remainingDepth;
		if (!showDragChrome) {
			handleHoverExit();
			return;
		}
		const target = untrack(() => hoverData?.target);
		if (target) handleHoverEnter(target);
	});

	// Horizontal tab overflow calculation, sliding active-tab pill & auto-scroll
	let tabsEl = $state<HTMLElement | null>(null);
	let overflowLeft = $state(0);
	let overflowRight = $state(0);
	let pill = $state<{ x: number; w: number; visible: boolean; animate: boolean }>({
		x: 0,
		w: 0,
		visible: false,
		animate: false
	});
	let pillPlaced = false;
	let pillRaf = 0;

	function syncActivePill(snap: boolean) {
		if (!tabsEl) {
			pill = { x: 0, w: 0, visible: false, animate: false };
			pillPlaced = false;
			return;
		}
		const activeEl = tabsEl.querySelector<HTMLElement>(`.${baseClass}__tab--active`);
		if (!activeEl) {
			pill = { x: 0, w: 0, visible: false, animate: false };
			pillPlaced = false;
			return;
		}
		const x = activeEl.offsetLeft;
		const w = activeEl.offsetWidth;
		const animate = !snap && pillPlaced && shouldAnimateTab(motion);
		pill = { x, w, visible: w > 0, animate };
		pillPlaced = w > 0;
	}

	function schedulePillSync(snap: boolean) {
		if (pillRaf) cancelAnimationFrame(pillRaf);
		pillRaf = requestAnimationFrame(() => {
			pillRaf = 0;
			syncActivePill(snap);
		});
	}

	function handleTabPointerDown(event: PointerEvent, tabId: Id) {
		if (!onPointerTabDragStart || event.button !== 0 || disableDrag || config.locked || rename) {
			return;
		}
		const target = event.target as HTMLElement | null;
		if (target?.closest('button, input')) return;
		onPointerTabDragStart(event, config, [tabId], 'tab', event.currentTarget as HTMLElement);
	}

	function handleBarPointerDown(event: PointerEvent) {
		if (!onPointerTabDragStart || event.button !== 0 || disableDrag || config.locked) {
			return;
		}
		onPointerTabDragStart(
			event,
			config,
			[...config.tabs],
			'group',
			event.currentTarget as HTMLElement
		);
	}

	function handleTabsWheel(event: WheelEvent) {
		if (config.tabs.length <= 1 || event.ctrlKey) return;
		if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
		if (Math.abs(event.deltaY) < 4) return;
		event.preventDefault();
		const delta = event.deltaY > 0 ? 1 : -1;
		const next = Math.min(Math.max(config.activeTabIndex + delta, 0), config.tabs.length - 1);
		if (next !== config.activeTabIndex) {
			config.activeTabIndex = next;
			onActivate?.(config);
		}
	}

	let overflowRaf = 0;

	function computeOverflow() {
		if (!tabsEl) return;
		if (tabsEl.scrollWidth <= tabsEl.clientWidth + 1) {
			overflowLeft = 0;
			overflowRight = 0;
			return;
		}
		const viewLeft = tabsEl.getBoundingClientRect().left;
		const viewRight = viewLeft + tabsEl.clientWidth;
		let left = 0;
		let right = 0;
		tabsEl.querySelectorAll<HTMLElement>(`.${baseClass}__tab`).forEach((t) => {
			const r = t.getBoundingClientRect();
			if (r.left < viewLeft - 1) left++;
			if (r.right > viewRight + 1) right++;
		});
		overflowLeft = left;
		overflowRight = right;
	}

	function scheduleOverflowMeasure() {
		if (overflowRaf) cancelAnimationFrame(overflowRaf);
		overflowRaf = requestAnimationFrame(() => {
			overflowRaf = 0;
			computeOverflow();
		});
	}

	$effect(() => {
		const el = tabsEl;
		if (!el) return;
		void config.tabs.length;
		void collapseInactiveTabs;
		scheduleOverflowMeasure();
		el.addEventListener('scroll', scheduleOverflowMeasure, { passive: true });
		const ro = new ResizeObserver(() => {
			// The overflow counters shrink the strip after a scroll and would clip the tab.
			if (followActiveTab) revealActiveTab(followBehavior);
			scheduleOverflowMeasure();
			syncActivePill(true);
		});
		ro.observe(el);
		el.querySelectorAll<HTMLElement>(`.${baseClass}__tab`).forEach((tab) => ro.observe(tab));
		el.addEventListener('wheel', stopFollowingActiveTab, { passive: true });
		el.addEventListener('touchmove', stopFollowingActiveTab, { passive: true });
		el.addEventListener('transitionend', onTabsTransitionEnd);
		return () => {
			cancelAnimationFrame(overflowRaf);
			overflowRaf = 0;
			if (pillRaf) {
				cancelAnimationFrame(pillRaf);
				pillRaf = 0;
			}
			el.removeEventListener('scroll', scheduleOverflowMeasure);
			el.removeEventListener('wheel', stopFollowingActiveTab);
			el.removeEventListener('touchmove', stopFollowingActiveTab);
			el.removeEventListener('transitionend', onTabsTransitionEnd);
			ro.disconnect();
		};
	});

	$effect(() => {
		void tabsEl;
		void config.activeTabIndex;
		void config.tabs.join('\0');
		void motion;
		void collapseInactiveTabs;
		void singleTabFullWidth;
		void hideTabBar;
		void config.grouped;
		schedulePillSync(!pillPlaced || !shouldAnimateTab(motion));
	});

	function onTabsTransitionEnd(event: TransitionEvent) {
		if (
			event.propertyName !== 'grid-template-columns' &&
			event.propertyName !== 'padding' &&
			event.propertyName !== 'gap' &&
			event.propertyName !== 'width'
		) {
			return;
		}
		if (followActiveTab) revealActiveTab(followBehavior);
		scheduleOverflowMeasure();
		syncActivePill(true);
	}

	function tabMark(title: string | undefined): string {
		const trimmed = title?.trim();
		if (!trimmed) return '?';
		return trimmed[0]!.toUpperCase();
	}

	function tabScrollEdgePad(container: HTMLElement, pillEl: HTMLElement | null): number {
		if (!pillEl) return 0;
		const pillPad = pillEl.getBoundingClientRect().width + 4;
		const fadeRaw = parseFloat(getComputedStyle(container).getPropertyValue('--hl-tab-fade-size'));
		const fadeSize = Number.isFinite(fadeRaw) && fadeRaw > 0 ? fadeRaw : 58;
		return Math.max(pillPad, fadeSize);
	}

	function scrollTabIntoContainer(
		container: HTMLElement,
		tab: HTMLElement,
		behavior: ScrollBehavior
	) {
		const c = container.getBoundingClientRect();
		const t = tab.getBoundingClientRect();
		const viewport = container.parentElement;
		const leftEl = viewport?.querySelector<HTMLElement>(`.${baseClass}__tab-scroll--left`);
		const rightEl = viewport?.querySelector<HTMLElement>(`.${baseClass}__tab-scroll--right`);
		const padLeft = tabScrollEdgePad(container, leftEl ?? null);
		const padRight = tabScrollEdgePad(container, rightEl ?? null);
		const leftBound = c.left + padLeft;
		const rightBound = c.right - padRight;
		let delta = 0;
		if (t.left < leftBound) delta = t.left - leftBound;
		else if (t.right > rightBound) delta = t.right - rightBound;
		if (Math.abs(delta) < 1) return;
		container.scrollTo({
			left: container.scrollLeft + delta,
			behavior
		});
	}

	let lastAutoScrollKey = '';
	let lastTabCount = 0;
	/** Follow the active tab when the strip resizes, until the user scrolls it. */
	let followActiveTab = false;
	let followBehavior: ScrollBehavior = 'auto';

	function revealActiveTab(behavior: ScrollBehavior) {
		const tab = tabsEl?.querySelector<HTMLElement>(`.${baseClass}__tab--active`);
		if (tabsEl && tab) scrollTabIntoContainer(tabsEl, tab, behavior);
	}

	function stopFollowingActiveTab() {
		followActiveTab = false;
	}

	$effect(() => {
		const el = tabsEl;
		if (!el) return;
		const index = config.activeTabIndex;
		const count = config.tabs.length;
		const key = `${index}:${config.tabs[index]}`;
		const added = count > lastTabCount;
		lastTabCount = count;
		if (key === lastAutoScrollKey) return;
		lastAutoScrollKey = key;
		// A new tab is shown at once; switching between tabs may glide.
		followBehavior = added ? 'instant' : programmaticScrollBehavior(motion);
		followActiveTab = true;
		revealActiveTab(followBehavior);
	});

	const counterTransitionMs = $derived.by(() => {
		if (motion === 'none') return 0;
		if (
			typeof window !== 'undefined' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			return 0;
		}
		return motion === 'reduced' ? 60 : 160;
	});

	function scrollTabs(dir: 1 | -1) {
		stopFollowingActiveTab();
		if (!tabsEl) return;
		const view = tabsEl.getBoundingClientRect();
		const viewport = tabsEl.parentElement;
		const leftEl = viewport?.querySelector<HTMLElement>(`.${baseClass}__tab-scroll--left`);
		const rightEl = viewport?.querySelector<HTMLElement>(`.${baseClass}__tab-scroll--right`);
		const padLeft = tabScrollEdgePad(tabsEl, leftEl ?? null);
		const padRight = tabScrollEdgePad(tabsEl, rightEl ?? null);
		const viewLeft = view.left + padLeft;
		const viewRight = view.right - padRight;
		const tabs = Array.from(tabsEl.querySelectorAll<HTMLElement>(`.${baseClass}__tab`));
		let delta = 0;
		if (dir === 1) {
			const next = tabs.find((t) => t.getBoundingClientRect().right > viewRight + 1);
			if (next) delta = next.getBoundingClientRect().right - viewRight;
		} else {
			for (let i = tabs.length - 1; i >= 0; i--) {
				const r = tabs[i]!.getBoundingClientRect();
				if (r.left < viewLeft - 1) {
					delta = r.left - viewLeft;
					break;
				}
			}
		}
		if (Math.abs(delta) < 1) return;
		tabsEl.scrollTo({
			left: Math.max(0, tabsEl.scrollLeft + delta),
			behavior: programmaticScrollBehavior(motion)
		});
	}

	onDestroy(handleHoverExit);

	const expandedSingleTabBar = $derived(config.tabs.length === 1 && singleTabFullWidth);
	const expandedSingleTabInlineChrome = $derived(expandedSingleTabBar && inlinePaneChrome);
</script>

<section
	class="{baseClass}{config.locked ? ` ${baseClass}__locked` : ''}"
	role="group"
	style={paneStyle}
	data-pane-id={paneId}
	data-tab-drag-chrome={showDragChrome ? 'true' : undefined}
	data-hl-single-tab={expandedSingleTabBar ? '' : undefined}
	data-hl-pane-focused={paneFocused ? '' : undefined}
	data-hl-pane-hovered={paneHovered ? 'true' : undefined}
	data-hl-shake={paneShaking ? 'true' : undefined}
	data-hl-enter={paneEnter ? '' : undefined}
	onanimationend={onPaneEnterAnimationEnd}
	onpointerenter={() => {
		onActivate?.(config);
		onPaneHover?.(paneId);
	}}
	onfocusin={() => onActivate?.(config)}
>
	{#if !hideTabBar && config.grouped !== false}
		<div class="{baseClass}__tab-bar">
			{#if tabCycleButtons && config.tabs.length > 1}
				<div class="{baseClass}__tab-cycle">
					<button
						type="button"
						class="{baseClass}__tab-cycle-btn{!onCycleTab && config.activeTabIndex === 0
							? ` ${baseClass}__tab-cycle-btn--at-edge`
							: ''}"
						aria-label="Previous tab"
						disabled={!onCycleTab && config.activeTabIndex === 0}
						onclick={() => cycleAdjacentTab(-1)}
					>
						<Icon name="arrow-left" class="{baseClass}__tab-cycle-icon" size={12} strokeWidth={2} />
					</button>
					<button
						type="button"
						class="{baseClass}__tab-cycle-btn{!onCycleTab &&
						config.activeTabIndex === config.tabs.length - 1
							? ` ${baseClass}__tab-cycle-btn--at-edge`
							: ''}"
						aria-label="Next tab"
						disabled={!onCycleTab && config.activeTabIndex === config.tabs.length - 1}
						onclick={() => cycleAdjacentTab(1)}
					>
						<Icon
							name="arrow-right"
							class="{baseClass}__tab-cycle-icon"
							size={12}
							strokeWidth={2}
						/>
					</button>
				</div>
			{/if}
			<!-- Tabs wrap with overlaid scroll overflow indicators + sticky + -->
			<div class="{baseClass}__tabs-wrap">
				<div
					bind:this={tabsViewportEl}
					class="{baseClass}__tabs-viewport"
					data-overflow-left={overflowLeft > 0 ? 'true' : undefined}
					data-overflow-right={overflowRight > 0 ? 'true' : undefined}
				>
					<!-- Tab list - roving tabindex on active tab, arrow-key navigation on container. -->
					<div
						bind:this={tabsEl}
						role="tablist"
						aria-label="Pane tabs"
						tabindex={config.tabs.length === 0 ? 0 : undefined}
						class="{baseClass}__tabs"
						onkeydown={handleKeyDown}
						onwheel={handleTabsWheel}
					>
						{#if onPointerTabDragStart}
							<div
								class="{baseClass}__active-pill{pill.animate
									? ''
									: ` ${baseClass}__active-pill--snap`}"
								aria-hidden="true"
								style={pill.visible
									? `transform: translate3d(${pill.x}px, 0, 0); width: ${pill.w}px;`
									: 'opacity: 0;'}
							></div>
						{/if}
						{#each config.tabs as tabId, index (tabId)}
							{@const tab = views.get(tabId)}
							{@const isActive = index === config.activeTabIndex}
							{@const isFirst = index === 0}
							{@const isPrevActive = index > 0 && config.activeTabIndex === index - 1}
							{@const panelExists = mountedViewIds
								? mountedViewIds.has(tabId)
								: keepAlive
									? visitedTabs.has(tabId)
									: isActive}
							{#if showDragChrome}
								<div
									class="{baseClass}__tab-drop-hint {baseClass}__tab-drop-hint--{index}{hoverData
										?.target.tabIndex === index
										? ` ${baseClass}__tab-drop-hint--hover`
										: ''}"
									aria-hidden="true"
								></div>
								<div
									class="{baseClass}__tab-drop-zone {baseClass}__tab-drop-zone--{index}"
									aria-hidden="true"
									ondragenter={(event) => handleDragOver(event, { tabIndex: index })}
									ondragover={(event) => handleDragOver(event, { tabIndex: index })}
									ondragleave={handleDragLeave}
								></div>
							{/if}
							<!-- Visual chip; the inner [role=tab] owns keyboard activation. -->
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								class="{baseClass}__tab{isActive ? ` ${baseClass}__tab--active` : ''}"
								role="presentation"
								data-view-id={tabId}
								data-tone={tab?.tone ?? 'accent'}
								data-busy={tab?.busy ? 'true' : undefined}
								data-hl-group={tab?.isGroup ? '' : undefined}
								data-tab-inactive={!isActive ? '' : undefined}
								data-hl-tab-collapsed={collapseInactiveTabs && !isActive && rename?.tabId !== tabId
									? ''
									: undefined}
								data-hl-tab-first={isFirst ? '' : undefined}
								data-hl-prev-active={isPrevActive ? '' : undefined}
								data-hl-dragging-source={draggingTabIds?.has(tabId) ? 'true' : undefined}
								data-hl-enter={tabEnterMarks.has(tabId) ? '' : undefined}
								title={collapseInactiveTabs && !isActive ? tab?.title : undefined}
								onanimationend={(event) => onTabEnterAnimationEnd(tabId, event)}
								draggable={!onPointerTabDragStart && !disableDrag && !config.locked}
								onpointerdown={(event) => handleTabPointerDown(event, tabId)}
								onauxclick={(event) => {
									if (event.button === 1 && onCloseTab && tab?.closable !== false) {
										event.preventDefault();
										event.stopPropagation();
										void requestCloseTab(tabId, 'pointer');
									}
								}}
								ondragstart={(event) => startTabDrag(event, [tabId])}
								onclick={() => {
									config.activeTabIndex = index;
									onActivate?.(config);
								}}
								ondblclick={() => beginRename(tabId)}
							>
								<div
									id="{effectiveUid}-tab-{index}"
									role="tab"
									aria-selected={isActive}
									aria-controls={panelExists ? `${effectiveUid}-panel-${index}` : undefined}
									aria-busy={tab?.busy ? 'true' : undefined}
									class="{baseClass}__tab-hit"
									data-view-id={tabId}
									tabindex={isActive ? 0 : -1}
									onclick={(event) => {
										event.stopPropagation();
										config.activeTabIndex = index;
										onActivate?.(config);
									}}
									ondblclick={(event) => {
										event.stopPropagation();
										beginRename(tabId);
									}}
									onkeydown={(event) => handleTabActivateKey(event, index)}
								>
									{#if tab?.busy}
										<span class="{baseClass}__tab-spinner" aria-hidden="true"></span>
									{:else if tab?.icon}
										<span class="{baseClass}__tab-icon" aria-hidden="true">
											{@render tab.icon()}
										</span>
									{:else if collapseInactiveTabs}
										<span class="{baseClass}__tab-mark" aria-hidden="true"
											>{tabMark(tab?.title)}</span
										>
									{/if}
									<div class="{baseClass}__tab-label">
										<div class="{baseClass}__tab-label-inner">
											{#if rename?.tabId === tabId}
												<input
													class="{baseClass}__tab-rename"
													bind:this={renameInput}
													bind:value={rename.draft}
													aria-label="Rename tab"
													onclick={(event) => event.stopPropagation()}
													ondblclick={(event) => event.stopPropagation()}
													onkeydown={(event) => {
														event.stopPropagation();
														if (event.key === 'Enter') {
															event.preventDefault();
															commitRename();
														} else if (event.key === 'Escape') {
															event.preventDefault();
															cancelRename();
														}
													}}
													onblur={commitRename}
												/>
											{:else}
												<span class="{baseClass}__tab-title">{tab?.title}</span>
											{/if}
											{#if tab?.badge !== undefined && tab?.badge !== ''}
												<span class="{baseClass}__tab-badge">{tab.badge}</span>
											{/if}
										</div>
									</div>
								</div>
								{#if expandedSingleTabInlineChrome && isActive}
									<div
										class="{baseClass}__tab-toolbar"
										role="presentation"
										onclick={(event) => event.stopPropagation()}
										ondblclick={(event) => event.stopPropagation()}
									>
										{#if inlinePaneChrome && ((tab?.tabControls?.length ?? 0) > 0 || activeTabControls.length > 0)}
											<div class="{baseClass}__tab-controls">
												{#each tab?.tabControls ?? [] as control (control)}
													<span class="{baseClass}__tab-control">
														{@render control(tabId)}
													</span>
												{/each}
												{#each activeTabControls as control (control)}
													<span class="{baseClass}__tab-control">
														{@render control(tabId)}
													</span>
												{/each}
											</div>
										{/if}
										{#if inlinePaneChrome && onCloseTab && tab?.closable !== false}
											<button
												type="button"
												class="{baseClass}__tab-close"
												aria-label={tab?.title ? `Close tab: ${tab.title}` : 'Close tab'}
												title="Close tab"
												onclick={(event) => {
													event.stopPropagation();
													void requestCloseTab(tabId, 'pointer');
												}}
												ondblclick={(event) => event.stopPropagation()}
											>
												<Icon name="x" size={12} strokeWidth={2} />
											</button>
										{/if}
										<div class="{baseClass}__tab-bar-actions {baseClass}__tab-bar-actions--in-tab">
											{@render trailingBarActions()}
										</div>
									</div>
								{:else}
									{#if inlinePaneChrome && ((tab?.tabControls?.length ?? 0) > 0 || (isActive && activeTabControls.length > 0))}
										<div
											class="{baseClass}__tab-controls"
											role="presentation"
											onclick={(event) => event.stopPropagation()}
											ondblclick={(event) => event.stopPropagation()}
										>
											{#each tab?.tabControls ?? [] as control (control)}
												<span class="{baseClass}__tab-control">
													{@render control(tabId)}
												</span>
											{/each}
											{#if isActive}
												{#each activeTabControls as control (control)}
													<span class="{baseClass}__tab-control">
														{@render control(tabId)}
													</span>
												{/each}
											{/if}
										</div>
									{/if}
									{#if inlinePaneChrome && onCloseTab && tab?.closable !== false}
										<button
											type="button"
											class="{baseClass}__tab-close"
											aria-label={tab?.title ? `Close tab: ${tab.title}` : 'Close tab'}
											title="Close tab"
											onclick={(event) => {
												event.stopPropagation();
												void requestCloseTab(tabId, 'pointer');
											}}
											ondblclick={(event) => event.stopPropagation()}
										>
											<Icon name="x" size={12} strokeWidth={2} />
										</button>
									{/if}
								{/if}
							</div>
						{/each}
						{#if showDragChrome}
							<div
								class="{baseClass}__tab-drop-hint {baseClass}__tab-drop-hint--{config.tabs
									.length} {baseClass}__tab-drop-hint--end{hoverData?.target.tabIndex ===
								config.tabs.length
									? ` ${baseClass}__tab-drop-hint--hover`
									: ''}"
								aria-hidden="true"
							></div>
							<div
								class="{baseClass}__tab-drop-zone {baseClass}__tab-drop-zone--{config.tabs
									.length} {baseClass}__tab-drop-zone--end"
								aria-hidden="true"
								ondragenter={(event) => handleDragOver(event, { tabIndex: config.tabs.length })}
								ondragover={(event) => handleDragOver(event, { tabIndex: config.tabs.length })}
								ondragleave={handleDragLeave}
							></div>
						{/if}
					</div>

					{#if closingTabs.length > 0}
						{#each closingTabs as clone (clone.key)}
							<div
								class="{baseClass}__tab-exit-clone"
								data-was-active={clone.isActive ? 'true' : undefined}
								data-was-focused={clone.wasFocused ? 'true' : undefined}
								data-leaving={clone.leaving ? 'true' : undefined}
								aria-hidden="true"
								style={`left: ${clone.left.toFixed(2)}px; top: ${clone.top.toFixed(2)}px; width: ${clone.width.toFixed(2)}px; height: ${clone.height.toFixed(2)}px;`}
								ontransitionend={(event) => {
									if (event.target === event.currentTarget && event.propertyName === 'opacity') {
										removeClosingTabClone(clone.key);
									}
								}}
							>
								<span>{clone.title}</span>
							</div>
						{/each}
					{/if}

					{#if overflowLeft > 0}
						<button
							type="button"
							class="{baseClass}__tab-scroll {baseClass}__tab-scroll--left"
							aria-label="{overflowLeft} {overflowLeft === 1
								? 'tab'
								: 'tabs'} off-screen to the left"
							title="{overflowLeft} {overflowLeft === 1 ? 'tab' : 'tabs'} off-screen to the left"
							transition:fly={{ x: -10, duration: counterTransitionMs, easing: cubicOut }}
							onclick={() => scrollTabs(-1)}
						>
							<Icon name="chevron-left" size={11} strokeWidth={2} />
							<span>{overflowLeft}</span>
						</button>
					{/if}

					{#if overflowRight > 0}
						<button
							type="button"
							class="{baseClass}__tab-scroll {baseClass}__tab-scroll--right"
							aria-label="{overflowRight} {overflowRight === 1
								? 'tab'
								: 'tabs'} off-screen to the right"
							title="{overflowRight} {overflowRight === 1 ? 'tab' : 'tabs'} off-screen to the right"
							transition:fly={{ x: 10, duration: counterTransitionMs, easing: cubicOut }}
							onclick={() => scrollTabs(1)}
						>
							<span>{overflowRight}</span>
							<Icon name="chevron-right" size={11} strokeWidth={2} />
						</button>
					{/if}
				</div>

				{#if !expandedSingleTabInlineChrome}
					<button
						type="button"
						class="{baseClass}__tab-add"
						onclick={handleAddTab}
						title="New tab"
						aria-label="New tab"
					>
						<Icon name="plus" class="{baseClass}__tab-add-icon" size={12} strokeWidth={2} />
					</button>
				{/if}
			</div>

			{#if !disableDrag && !config.locked && !expandedSingleTabBar}
				<div
					class="{baseClass}__tab-bar-drag"
					draggable={!onPointerTabDragStart}
					aria-hidden="true"
					onpointerdown={handleBarPointerDown}
					ondragstart={handleBarDragStart}
				></div>
			{/if}

			{#if !expandedSingleTabInlineChrome && (controls.length > 0 || (onCloseGroup && !config.locked))}
				<div class="{baseClass}__tab-bar-actions">
					{@render trailingBarActions(false)}
				</div>
			{/if}
		</div>
	{/if}

	{#snippet trailingBarActions(includeAdd = true)}
		{#if controls.length > 0}
			<div class="{baseClass}__controls">
				{#each controls as control (control)}
					<div class="{baseClass}__control">
						{#if config.tabs[config.activeTabIndex]}
							{@render control(config.tabs[config.activeTabIndex]!)}
						{/if}
					</div>
				{/each}
			</div>
		{/if}
		{#if onCloseGroup && !config.locked && !includeAdd}
			<button
				type="button"
				class="{baseClass}__group-close"
				onclick={(event) => {
					event.stopPropagation();
					onCloseGroup(config);
				}}
				title="Close pane"
				aria-label="Close pane"
			>
				<Icon name="x" size={12} strokeWidth={2} />
			</button>
		{/if}
		{#if includeAdd}
			<button
				type="button"
				class="{baseClass}__tab-add"
				onclick={handleAddTab}
				title="New tab"
				aria-label="New tab"
			>
				<Icon name="plus" class="{baseClass}__tab-add-icon" size={12} strokeWidth={2} />
			</button>
		{/if}
	{/snippet}

	<div class="{baseClass}__body">
		{#if (paneToolbar || toolbarStart || toolbarEnd) && config.tabs[config.activeTabIndex] !== undefined}
			{@const activeId = config.tabs[config.activeTabIndex]!}
			{#if views.get(activeId)?.hideToolbar !== true}
				<div class="{baseClass}__toolbar">
					{#if toolbarStart}
						<div class="{baseClass}__toolbar-start">{@render toolbarStart(activeId)}</div>
					{/if}
					{#if paneToolbar}
						<div class="{baseClass}__toolbar-main">{@render paneToolbar(activeId)}</div>
					{/if}
					{#if toolbarEnd}
						<div class="{baseClass}__toolbar-end">{@render toolbarEnd(activeId)}</div>
					{/if}
				</div>
			{/if}
		{/if}
		{#if renderContent}
			{#each config.tabs as tabId, index (tabId)}
				{@const isActivePanel = index === config.activeTabIndex}
				{@const showContent = keepAlive ? visitedTabs.has(tabId) : isActivePanel}
				<div
					id="{effectiveUid}-panel-{index}"
					role="tabpanel"
					aria-labelledby="{effectiveUid}-tab-{index}"
					class="{baseClass}__content{isActivePanel ? '' : ` ${baseClass}__content--hidden`}"
					style={isActivePanel ? '' : 'display: none !important;'}
					aria-hidden={isActivePanel ? undefined : 'true'}
				>
					{#if showContent}
						{@render views.get(tabId)?.snippet()}
					{/if}
				</div>
			{/each}
		{:else}
			{@const activeViewId = config.tabs[config.activeTabIndex]}
			{@const activeViewObj = activeViewId ? views.get(activeViewId) : undefined}
			<div
				class="{baseClass}__content {baseClass}__content-backdrop"
				data-hl-group-content={activeViewObj?.isGroup ? '' : undefined}
				aria-hidden="true"
			></div>
		{/if}
	</div>

	{#if showDragChrome && renderDropZones}
		<div class="{baseClass}__drop-zones">
			{#each ['top', 'right', 'bottom', 'left'] as side (side)}
				<div
					class="{baseClass}__drop-zone {baseClass}__drop-zone--{side}"
					role="region"
					ondragenter={(event) => handleDragOver(event, { side: side as DropSide })}
					ondragover={(event) => handleDragOver(event, { side: side as DropSide })}
					ondragleave={handleDragLeave}
				></div>
			{/each}
		</div>
		{#if hoverData?.target.side}
			<div class="{baseClass}__drop-hint {baseClass}__drop-hint--{hoverData.target.side}"></div>
		{/if}
	{/if}
</section>
