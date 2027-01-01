<script>
	import { onMount, tick, untrack } from 'svelte';
	import {
		getRect,
		getViewport,
		onViewportResize,
		onWindowKeyDown,
		pointOf,
		releasePointerCapture,
		setPointerCapture
	} from '#platform';
	import {
		applySplitRatio,
		computeDropHover,
		computeLayoutRects,
		computeReflowTransform,
		contentRectForPane,
		easeOutExpo,
		easeTab,
		ensureTabGroupIds,
		equalizeSplitRatio,
		focusAdjacentPaneInLayout,
		GHOST_CLEANUP_GRACE_MS,
		LAYOUT_DURATION_MS,
		nudgeActivePaneSizeInLayout,
		pointerToSplitRatio,
		removeViewFromLayout,
		RETIRE_DURATION_MS,
		shouldAnimateLayout,
		splitBoundsForIndex,
		splitFibonacciNewPaneInLayout,
		splitNewPaneInLayout,
		TAB_DURATION_MS,
		toggleMaximizedView
	} from '../../src/vendor/horizon-core.js';
	import {
		discoverHostFromNode,
		getMountCount,
		getSurfaceAttachment,
		onMountCountChange
	} from './surface.js';
	import { commitPointerDrop, removePaneFromLayout } from './layoutOps.js';
	import { BACKDROPS, paletteFor } from './theme.js';
	import PinOverlay from './PinOverlay.svelte';

	const TOP_BAR_H = 40;
	const TAB_BAR_H = 30;
	const STAGE_GAP = 6;
	const STAGE_PAD = 6;
	const MIN_PANE_W = 180;
	const MIN_PANE_H = 120;
	const DRAG_THRESHOLD_PX = 4;

	let host = $state(null);
	const isWaylandHost = $derived(Boolean(host));

	// Visual & motion controls (matching flat-layout-motion_mockup.html)
	let material = $state('solid'); // 'solid' | 'glass'
	let backdropIdx = $state(0);
	let motionMode = $state('full'); // 'full' | 'reduced' | 'none'
	let slowMo = $state(false);
	let viewport = $state(readSafeViewport());
	let tickClock = $state(formatClock());
	let layoutRevision = $state(0);
	let nextMockId = $state(6);
	let nextDeskId = $state(3);

	// Mount counts mirrored reactively for live Mount: 1 badge proof
	let mountCounts = $state({});

	// Multi-workspace state (for cross-desk pinned carry)
	function makeInitialDesk1() {
		const cfg = {
			root: {
				direction: 'horizontal',
				splitPoints: [0.56],
				views: [
					{ id: 'pane-left', tabs: ['term-1', 'readme-1'], activeTabIndex: 0 },
					{
						direction: 'vertical',
						splitPoints: [0.54],
						views: [
							{ id: 'pane-tr', tabs: ['client-1', 'outline-1'], activeTabIndex: 0 },
							{ id: 'pane-br', tabs: ['term-2'], activeTabIndex: 0 }
						]
					}
				]
			}
		};
		ensureTabGroupIds(cfg);
		return cfg;
	}

	function makeInitialDesk2() {
		const cfg = {
			root: {
				direction: 'horizontal',
				splitPoints: [0.5],
				views: [
					{ id: 'pane-d2-l', tabs: ['notes-1'], activeTabIndex: 0 },
					{ id: 'pane-d2-r', tabs: ['metrics-1'], activeTabIndex: 0 }
				]
			}
		};
		ensureTabGroupIds(cfg);
		return cfg;
	}

	let workspaces = $state([
		{ id: 'desk-1', name: 'Desk 1', config: makeInitialDesk1(), focusedViewId: 'term-1' },
		{ id: 'desk-2', name: 'Desk 2', config: makeInitialDesk2(), focusedViewId: 'notes-1' }
	]);
	let activeWorkspaceId = $state('desk-1');

	/** @type {Record<string, { id: string, title: string, appId: string, kind: 'wayland' | 'mock', snippet: string }>} */
	let views = $state({
		'term-1': {
			id: 'term-1',
			title: 'kitty — ~/turtleos',
			appId: 'kitty',
			kind: 'mock',
			snippet: '$ horizon-core --flat-stage --target=qml+web\n[ok] 2,728 parity assertions matched Node ↔ Qt QV4'
		},
		'readme-1': {
			id: 'readme-1',
			title: 'ADR-0012.md',
			appId: 'doc',
			kind: 'mock',
			snippet: 'One pure layout core (@turtle.tech/compositor/core), two renderers (Web + svelte-qml).'
		},
		'client-1': {
			id: 'client-1',
			title: 'Horizon Inspector',
			appId: 'client',
			kind: 'mock',
			snippet: 'Flat keyed 3-layer stage · Drag any tab or header spacer · Alt+P to pin across desks.'
		},
		'outline-1': {
			id: 'outline-1',
			title: 'Outline',
			appId: 'doc',
			kind: 'mock',
			snippet: 'L0 Canvas → L1 Frame → L2 Pane Card → L3 Content Well'
		},
		'term-2': {
			id: 'term-2',
			title: 'foot — wayland.log',
			appId: 'foot',
			kind: 'mock',
			snippet: '[ok] ShellSurfaceItem reparented without remount\n[ok] Drag resizers or double-click to equalize'
		},
		'notes-1': {
			id: 'notes-1',
			title: 'Scratchpad',
			appId: 'doc',
			kind: 'mock',
			snippet: 'Desk 2 — switch back to Desk 1 and press Alt+P on a tab to carry it here via PinOverlay.'
		},
		'metrics-1': {
			id: 'metrics-1',
			title: 'Frame Timing',
			appId: 'client',
			kind: 'mock',
			snippet: 'Solve (14 panes): ~0.1 ms\nLayout curve: Out Expo (280ms) · Tab curve: Snappy (170ms)'
		}
	});

	// Persistent Pin Overlay state (ADR-0011)
	let pinOpen = $state(false);
	let pinChassis = $state('modal'); // 'modal' | 'dock'
	let pinDockWidth = $state(380);
	let pinTabs = $state([]);
	let pinActiveTab = $state(null);

	// Resizer drag state
	let activeResize = $state(null);

	// Pointer tab/group drag state (ADR-0010)
	let stageNode = null;
	let pendingDrag = null;
	let activeDrag = $state(null);
	let dropHover = $state(null);
	let ghostRect = $state(null);
	let ghostBlocked = $state(false);
	let ghostKind = $state('side');
	let ghostRaf = 0;

	// Layout reflow animation state (clipping wrapper per paneId / viewId)
	let reflowPaneBoxes = $state({});
	let reflowViewBoxes = $state({});
	let reflowRaf = 0;

	// Retiring pane ghosts (TRL-20)
	let retiringGhosts = $state([]);

	// Min-size split rejection red-border shake (ADR-0010)
	let shakePaneId = $state(null);
	let shakeOffsetX = $state(0);
	let shakeRaf = 0;

	// Sliding active-tab pill geometry per paneId
	let tabStripNodes = new Map();
	let tabItemNodes = new Map();
	let pillBoxes = $state({});
	let pillAnims = new Map();

	// Close-group confirmation modal (ADR-0010 §4)
	let confirmClosePane = $state(null); // { paneId, tabCount } | null
	let skipCloseGroupConfirm = $state(false);
	let dontShowAgainChecked = $state(false);

	const palette = $derived(paletteFor(material));
	const backdrop = $derived(BACKDROPS[backdropIdx % BACKDROPS.length]);
	const slowFactor = $derived(slowMo ? 4 : 1);

	const activeWorkspace = $derived.by(() => {
		for (let i = 0; i < workspaces.length; i++) {
			if (workspaces[i].id === activeWorkspaceId) return workspaces[i];
		}
		return workspaces[0];
	});

	const stageViewport = $derived.by(() => {
		const dockReserve = pinOpen && pinChassis === 'dock' ? pinDockWidth + STAGE_GAP : 0;
		return {
			width: Math.max(320, viewport.width - dockReserve),
			height: Math.max(200, viewport.height - TOP_BAR_H)
		};
	});

	const fullStageViewport = $derived({
		width: Math.max(320, viewport.width),
		height: Math.max(200, viewport.height - TOP_BAR_H)
	});

	const solved = $derived.by(() => {
		void layoutRevision;
		const cfg = activeWorkspace ? activeWorkspace.config : null;
		if (!cfg || !cfg.root) {
			return { panes: new Map(), paneList: [], resizers: [] };
		}
		if (cfg.maximizedView) {
			const maxId = cfg.maximizedView;
			const single = { id: 'maximized-pane', tabs: [maxId], activeTabIndex: 0 };
			return computeLayoutRects(single, stageViewport, {
				gap: STAGE_GAP,
				outerPadding: STAGE_PAD,
				minPaneW: MIN_PANE_W,
				minPaneH: MIN_PANE_H
			});
		}
		return computeLayoutRects(cfg.root, stageViewport, {
			gap: STAGE_GAP,
			outerPadding: STAGE_PAD,
			minPaneW: MIN_PANE_W,
			minPaneH: MIN_PANE_H
		});
	});

	// Precomputed pane render models (zero {@const} tags -> 0 compiler warnings)
	const renderedPanes = $derived.by(() => {
		const out = [];
		const list = solved.paneList;
		const focusedId = activeWorkspace ? activeWorkspace.focusedViewId : '';
		const maxView = activeWorkspace && activeWorkspace.config ? activeWorkspace.config.maximizedView : undefined;
		for (let i = 0; i < list.length; i++) {
			const pane = list[i];
			const activeIdx = pane.config.activeTabIndex || 0;
			const activeTabId = pane.config.tabs[activeIdx] || pane.config.tabs[0] || '';
			const isFocused = activeTabId === focusedId;
			const isShaking = shakePaneId === pane.id;
			const anim = reflowPaneBoxes[pane.id];
			const wrapX = (anim ? anim.x : pane.x) + (isShaking ? shakeOffsetX : 0);
			const wrapY = anim ? anim.y : pane.y;
			const wrapW = anim ? anim.w : pane.w;
			const wrapH = anim ? anim.h : pane.h;
			const tabs = [];
			for (let t = 0; t < pane.config.tabs.length; t++) {
				const vid = pane.config.tabs[t];
				const v = views[vid];
				const isDraggingThis = Boolean(activeDrag && activeDrag.tabIds.indexOf(vid) >= 0);
				tabs.push({
					viewId: vid,
					index: t,
					title: v ? v.title : vid,
					isActive: t === activeIdx,
					isDragging: isDraggingThis
				});
			}
			out.push({
				id: pane.id,
				pane,
				activeTabId,
				isFocused,
				isShaking,
				isMaximized: maxView === activeTabId,
				tabCount: pane.config.tabs.length,
				wrapRect: { x: wrapX, y: wrapY, w: wrapW, h: wrapH },
				innerW: pane.w,
				innerH: pane.h,
				tabs
			});
		}
		return out;
	});

	// Flat keyed view models indexed by immutable string viewId -> Mount: 1 strictly guaranteed!
	const flatViewState = $derived.by(() => {
		const ids = [];
		const byId = {};
		const list = solved.paneList;
		for (let i = 0; i < list.length; i++) {
			const pane = list[i];
			const cRect = contentRectForPane(pane, { tabBarHeight: TAB_BAR_H, contentInset: 1 });
			const tabs = pane.config.tabs;
			const activeIdx = pane.config.activeTabIndex || 0;
			const isShaking = shakePaneId === pane.id;
			for (let t = 0; t < tabs.length; t++) {
				const vid = tabs[t];
				const v = views[vid];
				const anim = reflowViewBoxes[vid];
				const wrapX = (anim ? anim.x : cRect.x) + (isShaking ? shakeOffsetX : 0);
				const wrapY = anim ? anim.y : cRect.y;
				const wrapW = anim ? anim.w : cRect.w;
				const wrapH = anim ? anim.h : cRect.h;
				ids.push(vid);
				byId[vid] = {
					viewId: vid,
					paneId: pane.id,
					active: t === activeIdx,
					title: v ? v.title : vid,
					appId: v ? v.appId : 'surface',
					snippet: v ? v.snippet : '',
					wrapRect: { x: wrapX, y: wrapY, w: wrapW, h: wrapH },
					finalRect: cRect
				};
			}
		}
		return { ids, byId };
	});

	function readSafeViewport() {
		const vp = getViewport();
		return {
			width: vp && vp.width > 0 ? vp.width : 1280,
			height: vp && vp.height > 0 ? vp.height : 800
		};
	}

	function formatClock() {
		const d = new Date();
		const hh = String(d.getHours()).padStart(2, '0');
		const mm = String(d.getMinutes()).padStart(2, '0');
		return hh + ':' + mm;
	}

	function rectClass(r) {
		return (
			'absolute left-[' +
			Math.round(r.x) +
			'px] top-[' +
			Math.round(r.y) +
			'px] w-[' +
			Math.max(1, Math.round(r.w)) +
			'px] h-[' +
			Math.max(1, Math.round(r.h)) +
			'px]'
		);
	}

	function sizeClass(w, h) {
		return 'w-[' + Math.max(1, Math.round(w)) + 'px] h-[' + Math.max(1, Math.round(h)) + 'px]';
	}

	function firstViewIdIn(cfg) {
		if (!cfg || !cfg.root) return '';
		let node = cfg.root;
		while (node && !('tabs' in node)) {
			node = node.views && node.views[0];
		}
		if (node && node.tabs && node.tabs.length > 0) {
			return node.tabs[node.activeTabIndex || 0] || node.tabs[0];
		}
		return '';
	}

	// Snapshot current geometry, apply nextConfig, and run translate+clip reflow + retiring ghosts.
	function commitLayout(nextConfig, cause, nextFocusId) {
		const ws = activeWorkspace;
		if (!ws) return;

		const prevPanes = new Map();
		const prevViews = new Map();
		const oldList = solved.paneList;
		for (let i = 0; i < oldList.length; i++) {
			const p = oldList[i];
			const anim = reflowPaneBoxes[p.id];
			prevPanes.set(p.id, {
				x: anim ? anim.x : p.x,
				y: anim ? anim.y : p.y,
				w: anim ? anim.w : p.w,
				h: anim ? anim.h : p.h,
				title: (views[p.config.tabs[p.config.activeTabIndex || 0]] || {}).title || p.id
			});
			const cRect = contentRectForPane(p, { tabBarHeight: TAB_BAR_H, contentInset: 1 });
			for (let t = 0; t < p.config.tabs.length; t++) {
				const vid = p.config.tabs[t];
				const vAnim = reflowViewBoxes[vid];
				prevViews.set(vid, {
					x: vAnim ? vAnim.x : cRect.x,
					y: vAnim ? vAnim.y : cRect.y,
					w: vAnim ? vAnim.w : cRect.w,
					h: vAnim ? vAnim.h : cRect.h
				});
			}
		}

		ws.config = nextConfig;
		if (nextFocusId !== undefined) {
			ws.focusedViewId = nextFocusId;
		} else if (!ws.focusedViewId || !views[ws.focusedViewId]) {
			ws.focusedViewId = firstViewIdIn(nextConfig);
		}
		layoutRevision += 1;

		const shouldAnim = shouldAnimateLayout(motionMode, cause || 'pointer');
		if (!shouldAnim) {
			cancelReflow();
			schedulePillSync(false);
			return;
		}

		// Compute solved target rects directly from nextConfig for smooth rAF reflow
		const targetSolved = nextConfig.root
			? computeLayoutRects(
					nextConfig.maximizedView
						? { id: 'maximized-pane', tabs: [nextConfig.maximizedView], activeTabIndex: 0 }
						: nextConfig.root,
					stageViewport,
					{ gap: STAGE_GAP, outerPadding: STAGE_PAD, minPaneW: MIN_PANE_W, minPaneH: MIN_PANE_H }
				)
			: { panes: new Map(), paneList: [], resizers: [] };

		// Spawn retiring pane ghosts for panes that disappeared (TRL-20)
		for (const [oldId, oldRect] of prevPanes) {
			if (!targetSolved.panes.has(oldId)) {
				spawnRetiringGhost(oldId, oldRect);
			}
		}

		// Collect surviving panes & views whose geometry changed
		const panePairs = [];
		const viewPairs = [];
		for (let i = 0; i < targetSolved.paneList.length; i++) {
			const toPane = targetSolved.paneList[i];
			const fromPane = prevPanes.get(toPane.id);
			if (
				fromPane &&
				(Math.abs(fromPane.x - toPane.x) > 0.5 ||
					Math.abs(fromPane.y - toPane.y) > 0.5 ||
					Math.abs(fromPane.w - toPane.w) > 0.5 ||
					Math.abs(fromPane.h - toPane.h) > 0.5)
			) {
				panePairs.push({ id: toPane.id, from: fromPane, to: toPane });
			}
			const toContent = contentRectForPane(toPane, { tabBarHeight: TAB_BAR_H, contentInset: 1 });
			for (let t = 0; t < toPane.config.tabs.length; t++) {
				const vid = toPane.config.tabs[t];
				const fromView = prevViews.get(vid);
				if (
					fromView &&
					(Math.abs(fromView.x - toContent.x) > 0.5 ||
						Math.abs(fromView.y - toContent.y) > 0.5 ||
						Math.abs(fromView.w - toContent.w) > 0.5 ||
						Math.abs(fromView.h - toContent.h) > 0.5)
				) {
					viewPairs.push({ id: vid, from: fromView, to: toContent });
				}
			}
		}

		startReflowLoop(panePairs, viewPairs);
		schedulePillSync(true);
	}

	function cancelReflow() {
		if (reflowRaf) {
			cancelAnimationFrame(reflowRaf);
			reflowRaf = 0;
		}
		reflowPaneBoxes = {};
		reflowViewBoxes = {};
	}

	function startReflowLoop(panePairs, viewPairs) {
		cancelReflow();
		if (panePairs.length === 0 && viewPairs.length === 0) return;
		const dur = LAYOUT_DURATION_MS * slowFactor;
		const t0 = Date.now();

		const step = () => {
			const rawT = Math.min(1, (Date.now() - t0) / dur);
			const eased = easeOutExpo(rawT);
			if (rawT >= 1) {
				cancelReflow();
				schedulePillSync(false);
				return;
			}
			const nextP = {};
			for (let i = 0; i < panePairs.length; i++) {
				const { id, from, to } = panePairs[i];
				const tf = computeReflowTransform(from, to, eased);
				if (tf.active) {
					nextP[id] = {
						x: to.x + tf.tx,
						y: to.y + tf.ty,
						w: Math.max(1, to.w - tf.clipRight),
						h: Math.max(1, to.h - tf.clipBottom)
					};
				}
			}
			const nextV = {};
			for (let i = 0; i < viewPairs.length; i++) {
				const { id, from, to } = viewPairs[i];
				const tf = computeReflowTransform(from, to, eased);
				if (tf.active) {
					nextV[id] = {
						x: to.x + tf.tx,
						y: to.y + tf.ty,
						w: Math.max(1, to.w - tf.clipRight),
						h: Math.max(1, to.h - tf.clipBottom)
					};
				}
			}
			reflowPaneBoxes = nextP;
			reflowViewBoxes = nextV;
			reflowRaf = requestAnimationFrame(step);
		};
		reflowRaf = requestAnimationFrame(step);
	}

	function spawnRetiringGhost(paneId, rect) {
		const gid = 'ghost-' + paneId + '-' + Date.now();
		const dur = RETIRE_DURATION_MS * slowFactor;
		const startedAt = Date.now();
		retiringGhosts = [...retiringGhosts, { id: gid, rect, title: rect.title || '', progress: 0 }];

		const tickGhost = () => {
			const t = Math.min(1, (Date.now() - startedAt) / dur);
			const next = [];
			for (let i = 0; i < retiringGhosts.length; i++) {
				const g = retiringGhosts[i];
				if (g.id === gid) {
					if (t < 1) next.push({ ...g, progress: t });
				} else {
					next.push(g);
				}
			}
			retiringGhosts = next;
			if (t < 1) {
				requestAnimationFrame(tickGhost);
			}
		};
		requestAnimationFrame(tickGhost);

		setTimeout(() => {
			retiringGhosts = retiringGhosts.filter((g) => g.id !== gid);
		}, dur + GHOST_CLEANUP_GRACE_MS);
	}

	function triggerPaneShake(paneId) {
		if (shakeRaf) cancelAnimationFrame(shakeRaf);
		shakePaneId = paneId;
		const dur = 260 * slowFactor;
		const t0 = Date.now();
		const step = () => {
			const t = Math.min(1, (Date.now() - t0) / dur);
			if (t >= 1) {
				shakePaneId = null;
				shakeOffsetX = 0;
				shakeRaf = 0;
				return;
			}
			// Damped horizontal oscillation (3 cycles)
			shakeOffsetX = Math.round(Math.sin(t * Math.PI * 6) * (1 - t) * 7);
			shakeRaf = requestAnimationFrame(step);
		};
		shakeRaf = requestAnimationFrame(step);
	}

	// Sliding active-tab pill measurement + animation (ADR-0010 §4)
	// Memoized attachments so Svelte 5 never re-runs them on unrelated pane updates.
	const tabStripAttachments = new Map();
	const tabItemAttachments = new Map();

	function bindTabStrip(paneId) {
		let fn = tabStripAttachments.get(paneId);
		if (fn) return fn;
		fn = (node) => {
			tabStripNodes.set(paneId, node);
			schedulePillSync(false);
			return () => {
				tabStripNodes.delete(paneId);
			};
		};
		tabStripAttachments.set(paneId, fn);
		return fn;
	}

	function bindTabItem(paneId, viewId) {
		const key = paneId + ':' + viewId;
		let fn = tabItemAttachments.get(key);
		if (fn) return fn;
		fn = (node) => {
			tabItemNodes.set(key, node);
			schedulePillSync(false);
			return () => {
				tabItemNodes.delete(key);
			};
		};
		tabItemAttachments.set(key, fn);
		return fn;
	}

	let pillSyncScheduled = false;
	function schedulePillSync(animate) {
		if (pillSyncScheduled && !animate) return;
		pillSyncScheduled = true;
		tick().then(() => {
			pillSyncScheduled = false;
			const list = solved.paneList;
			let nextBoxes = null;
			for (let i = 0; i < list.length; i++) {
				const pane = list[i];
				const activeVid = pane.config.tabs[pane.config.activeTabIndex || 0];
				const stripNode = tabStripNodes.get(pane.id);
				const tabNode = tabItemNodes.get(pane.id + ':' + activeVid);
				if (!stripNode || !tabNode) continue;
				const sr = getRect(stripNode);
				const tr = getRect(tabNode);
				if (tr.width <= 0) continue;
				const target = { x: Math.max(0, tr.x - sr.x), w: tr.width };
				const prev = pillBoxes[pane.id];
				const changed = !prev || Math.abs(prev.x - target.x) > 0.5 || Math.abs(prev.w - target.w) > 0.5;
				if (!changed) continue;
				const canAnim = animate && motionMode === 'full' && prev;
				if (!canAnim) {
					if (!nextBoxes) nextBoxes = { ...pillBoxes };
					nextBoxes[pane.id] = target;
				} else {
					animatePill(pane.id, prev, target);
				}
			}
			if (nextBoxes) pillBoxes = nextBoxes;
		});
	}

	function animatePill(paneId, from, to) {
		const prevRaf = pillAnims.get(paneId);
		if (prevRaf) cancelAnimationFrame(prevRaf);
		const dur = TAB_DURATION_MS * slowFactor;
		const t0 = Date.now();
		const step = () => {
			const t = Math.min(1, (Date.now() - t0) / dur);
			const e = easeTab(t);
			const cur = {
				x: from.x + (to.x - from.x) * e,
				w: from.w + (to.w - from.w) * e
			};
			pillBoxes = { ...pillBoxes, [paneId]: cur };
			if (t < 1) {
				pillAnims.set(paneId, requestAnimationFrame(step));
			} else {
				pillAnims.delete(paneId);
			}
		};
		pillAnims.set(paneId, requestAnimationFrame(step));
	}

	// Layout CRUD helpers
	function addViewToLayout(viewId, title, appId, kind, direction, cause) {
		views[viewId] = {
			id: viewId,
			title: title || viewId,
			appId: appId || 'client',
			kind: kind || 'mock',
			snippet:
				appId === 'kitty'
					? '$ kitty --wayland-display=turtle-svelte-0\nready · Mount: 1 survival active'
					: appId === 'foot'
						? '[foot] terminal ready · Drag tab to split or merge'
						: 'Live client surface · Alt+P to pin into PinOverlay'
		};
		const ws = activeWorkspace;
		if (!ws) return;
		const cfg = ws.config;
		let next;
		if (!cfg.root) {
			next = { root: { id: 'pane-' + viewId, tabs: [viewId], activeTabIndex: 0 } };
			ensureTabGroupIds(next);
		} else if (direction) {
			const res = splitNewPaneInLayout(cfg, ws.focusedViewId || firstViewIdIn(cfg), direction, viewId);
			ensureTabGroupIds(res.config);
			next = res.config;
		} else {
			const res = splitFibonacciNewPaneInLayout(cfg, ws.focusedViewId || firstViewIdIn(cfg), viewId);
			ensureTabGroupIds(res.config);
			next = res.config;
		}
		commitLayout(next, cause || 'pointer', viewId);
	}

	function addTabToPane(pane, appKey) {
		if (isWaylandHost && host && typeof host.spawn === 'function') {
			host.spawn(appKey || 'kitty');
			return;
		}
		const n = nextMockId;
		nextMockId += 1;
		const id = (appKey || 'tab') + '-' + n;
		views[id] = {
			id,
			title: 'Tab #' + n,
			appId: appKey || 'client',
			kind: 'mock',
			snippet: 'Added directly into ' + pane.id + ' · Drag out to split into a new pane.'
		};
		pane.config.tabs.push(id);
		pane.config.activeTabIndex = pane.config.tabs.length - 1;
		activeWorkspace.focusedViewId = id;
		layoutRevision += 1;
		schedulePillSync(true);
	}

	function spawnApp(appKey, direction) {
		if (isWaylandHost && host && typeof host.spawn === 'function') {
			host.spawn(appKey);
			return;
		}
		const n = nextMockId;
		nextMockId += 1;
		const id = appKey + '-' + n;
		const label =
			appKey === 'kitty'
				? 'kitty — shell #' + n
				: appKey === 'foot'
					? 'foot — logs #' + n
					: 'Matter Client #' + n;
		addViewToLayout(id, label, appKey, 'mock', direction, 'pointer');
	}

	function closeView(viewId, cause) {
		if (isWaylandHost && host && typeof host.closeSurface === 'function') {
			host.closeSurface(viewId);
		}
		removeViewInternal(viewId, cause || 'pointer');
	}

	function removeViewInternal(viewId, cause) {
		// Also remove if it lives in PinOverlay
		const pinIdx = pinTabs.indexOf(viewId);
		if (pinIdx >= 0) {
			const nextPins = pinTabs.filter((id) => id !== viewId);
			pinTabs = nextPins;
			if (pinActiveTab === viewId) {
				pinActiveTab = nextPins.length > 0 ? nextPins[Math.max(0, pinIdx - 1)] : null;
			}
			if (nextPins.length === 0) pinOpen = false;
			delete views[viewId];
			return;
		}

		// Search all workspaces (in case a Wayland client closed on a background desk)
		for (let i = 0; i < workspaces.length; i++) {
			const ws = workspaces[i];
			if (!ws.config || !ws.config.root) continue;
			const next = removeViewFromLayout(ws.config, viewId);
			if (next !== ws.config) {
				if (next.maximizedView === viewId) {
					delete next.maximizedView;
				}
				if (ws.id === activeWorkspaceId) {
					const nextFocus = ws.focusedViewId === viewId ? firstViewIdIn(next) : ws.focusedViewId;
					commitLayout(next, cause || 'pointer', nextFocus);
				} else {
					ws.config = next;
					if (ws.focusedViewId === viewId) ws.focusedViewId = firstViewIdIn(next);
				}
				break;
			}
		}
		delete views[viewId];
	}

	function requestClosePane(pane) {
		if (pane.config.tabs.length > 1 && !skipCloseGroupConfirm) {
			dontShowAgainChecked = false;
			confirmClosePane = { paneId: pane.id, tabCount: pane.config.tabs.length };
			return;
		}
		executeClosePane(pane.id);
	}

	function executeClosePane(paneId) {
		const ws = activeWorkspace;
		if (!ws || !ws.config) return;
		const res = removePaneFromLayout(ws.config, paneId);
		for (let i = 0; i < res.removedViewIds.length; i++) {
			const vid = res.removedViewIds[i];
			if (isWaylandHost && host && typeof host.closeSurface === 'function') {
				host.closeSurface(vid);
			}
			delete views[vid];
		}
		confirmClosePane = null;
		commitLayout(res.config, 'pointer', firstViewIdIn(res.config));
	}

	function selectPaneTab(pane, idx) {
		if (pane.config.activeTabIndex === idx) {
			focusView(pane.config.tabs[idx]);
			return;
		}
		pane.config.activeTabIndex = idx;
		const vid = pane.config.tabs[idx];
		activeWorkspace.focusedViewId = vid;
		if (isWaylandHost && host && typeof host.focusSurface === 'function') {
			host.focusSurface(vid);
		}
		layoutRevision += 1;
		schedulePillSync(true);
	}

	function focusView(viewId) {
		if (!activeWorkspace || !viewId) return;
		activeWorkspace.focusedViewId = viewId;
		if (isWaylandHost && host && typeof host.focusSurface === 'function') {
			host.focusSurface(viewId);
		}
	}

	function toggleMaximize(viewId, cause) {
		if (!activeWorkspace) return;
		const next = toggleMaximizedView(activeWorkspace.config, viewId);
		commitLayout(next, cause || 'pointer', viewId);
	}

	// Pin Overlay actions (ADR-0011)
	function pinView(viewId) {
		if (!viewId || !activeWorkspace || !activeWorkspace.config.root) return;
		if (pinTabs.indexOf(viewId) >= 0) {
			pinActiveTab = viewId;
			pinOpen = true;
			return;
		}
		const next = removeViewFromLayout(activeWorkspace.config, viewId);
		if (next.maximizedView === viewId) delete next.maximizedView;
		pinTabs = [...pinTabs, viewId];
		pinActiveTab = viewId;
		pinOpen = true;
		commitLayout(next, 'pointer', firstViewIdIn(next));
	}

	function unpinView(viewId) {
		const idx = pinTabs.indexOf(viewId);
		if (idx < 0) return;
		const nextPins = pinTabs.filter((id) => id !== viewId);
		pinTabs = nextPins;
		pinActiveTab = nextPins.length > 0 ? nextPins[Math.max(0, idx - 1)] : null;
		if (nextPins.length === 0) pinOpen = false;

		const ws = activeWorkspace;
		if (!ws) return;
		let next;
		if (!ws.config.root) {
			next = { root: { id: 'pane-' + viewId, tabs: [viewId], activeTabIndex: 0 } };
			ensureTabGroupIds(next);
		} else {
			const res = splitFibonacciNewPaneInLayout(ws.config, ws.focusedViewId || firstViewIdIn(ws.config), viewId);
			ensureTabGroupIds(res.config);
			next = res.config;
		}
		commitLayout(next, 'pointer', viewId);
	}

	function switchWorkspace(wsId) {
		if (wsId === activeWorkspaceId) return;
		cancelReflow();
		activeWorkspaceId = wsId;
		layoutRevision += 1;
		schedulePillSync(false);
	}

	function addWorkspace() {
		const n = nextDeskId;
		nextDeskId += 1;
		const id = 'desk-' + n;
		workspaces = [...workspaces, { id, name: 'Desk ' + n, config: { root: undefined }, focusedViewId: '' }];
		switchWorkspace(id);
	}

	// Pointer resizer handlers (coalesced on pointerup, ADR-0011)
	function onResizerDown(resizer, ev) {
		const target = ev.currentTarget || ev.target;
		if (target) setPointerCapture(target, ev.pointerId || 1);
		activeResize = { resizerId: resizer.id, resizer, target };
	}

	function onResizerMove(resizer, ev) {
		if (!activeResize || activeResize.resizerId !== resizer.id) return;
		const pt = pointOf(ev);
		const posInStage = resizer.direction === 'horizontal' ? pt.x : pt.y - TOP_BAR_H;
		const ratio = pointerToSplitRatio(resizer, posInStage, STAGE_GAP);
		const bounds = splitBoundsForIndex(resizer.split, resizer.index);
		const res = applySplitRatio(resizer.split, resizer.index, ratio, {
			min: Math.max(bounds.min, resizer.minRatio),
			max: Math.min(bounds.max, resizer.maxRatio)
		});
		if (res.changed) {
			layoutRevision += 1;
			schedulePillSync(false);
		}
	}

	function onResizerUp(resizer, ev) {
		if (!activeResize || activeResize.resizerId !== resizer.id) return;
		if (activeResize.target) releasePointerCapture(activeResize.target, ev.pointerId || 1);
		activeResize = null;
	}

	function onResizerDblClick(resizer) {
		const eq = equalizeSplitRatio(resizer);
		resizer.split.splitPoints[resizer.index] = eq;
		layoutRevision += 1;
		schedulePillSync(false);
	}

	// Pointer-captured tab & whole-group drag (ADR-0010)
	function beginPendingDrag(mode, pane, tabIds, activeTabId, title, ev) {
		if (ev.button && ev.button !== 0) return;
		const pt = pointOf(ev);
		const targetEl = ev.currentTarget || ev.target;
		const rect = targetEl ? getRect(targetEl) : { x: pt.x - 40, y: pt.y - 12, width: 120, height: 24 };
		pendingDrag = {
			pointerId: ev.pointerId || 1,
			mode,
			sourcePaneId: pane.id,
			tabIds: tabIds.slice(),
			activeTabId,
			title,
			startX: pt.x,
			startY: pt.y,
			grabOffsetX: Math.max(8, Math.min(rect.width - 8, pt.x - rect.x)),
			grabOffsetY: Math.max(6, Math.min(rect.height - 6, pt.y - rect.y)),
			chipW: Math.max(96, Math.min(200, Math.round(rect.width || 120))),
			chipH: Math.max(24, Math.min(30, Math.round(rect.height || 24)))
		};
		if (stageNode) setPointerCapture(stageNode, pendingDrag.pointerId);
	}

	function measureTabStripForCore(pane) {
		const stripNode = tabStripNodes.get(pane.id);
		const stageRect = stageNode ? getRect(stageNode) : { x: 0, y: TOP_BAR_H };
		const stripRectRaw = stripNode ? getRect(stripNode) : null;
		const stripRect = stripRectRaw
			? {
					left: stripRectRaw.x - stageRect.x,
					top: stripRectRaw.y - stageRect.y,
					width: stripRectRaw.width,
					height: stripRectRaw.height
				}
			: { left: pane.x + 4, top: pane.y + 3, width: pane.w - 8, height: TAB_BAR_H - 6 };

		const tabRects = [];
		for (let i = 0; i < pane.config.tabs.length; i++) {
			const vid = pane.config.tabs[i];
			const tNode = tabItemNodes.get(pane.id + ':' + vid);
			if (!tNode) continue;
			const tr = getRect(tNode);
			if (tr.width > 0) {
				tabRects.push({
					left: tr.x - stageRect.x,
					right: tr.x - stageRect.x + tr.width
				});
			}
		}
		return { stripRect, tabRects };
	}

	function startGhostLerp(targetRect, blocked, kind) {
		ghostBlocked = blocked;
		ghostKind = kind;
		if (!ghostRect || motionMode !== 'full') {
			ghostRect = { ...targetRect };
			return;
		}
		if (ghostRaf) cancelAnimationFrame(ghostRaf);
		const step = () => {
			if (!dropHover || !dropHover.ghostRect) {
				ghostRaf = 0;
				return;
			}
			const t = dropHover.ghostRect;
			const c = ghostRect || t;
			const k = slowMo ? 0.1 : 0.3;
			const nx = c.x + (t.x - c.x) * k;
			const ny = c.y + (t.y - c.y) * k;
			const nw = c.w + (t.w - c.w) * k;
			const nh = c.h + (t.h - c.h) * k;
			const done =
				Math.abs(nx - t.x) < 0.5 &&
				Math.abs(ny - t.y) < 0.5 &&
				Math.abs(nw - t.w) < 0.5 &&
				Math.abs(nh - t.h) < 0.5;
			ghostRect = done ? { ...t } : { x: nx, y: ny, w: nw, h: nh };
			if (!done) {
				ghostRaf = requestAnimationFrame(step);
			} else {
				ghostRaf = 0;
			}
		};
		ghostRaf = requestAnimationFrame(step);
	}

	function cancelDrag() {
		if (ghostRaf) {
			cancelAnimationFrame(ghostRaf);
			ghostRaf = 0;
		}
		const pid = activeDrag ? activeDrag.pointerId : pendingDrag ? pendingDrag.pointerId : 1;
		if (stageNode) releasePointerCapture(stageNode, pid);
		pendingDrag = null;
		activeDrag = null;
		dropHover = null;
		ghostRect = null;
	}

	function onStagePointerMove(ev) {
		if (!pendingDrag && !activeDrag) return;
		const pt = pointOf(ev);
		if (pendingDrag && !activeDrag) {
			const dx = pt.x - pendingDrag.startX;
			const dy = pt.y - pendingDrag.startY;
			if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
			activeDrag = { ...pendingDrag, clientX: pt.x, clientY: pt.y };
			pendingDrag = null;
		}
		if (!activeDrag) return;
		activeDrag = { ...activeDrag, clientX: pt.x, clientY: pt.y };

		const stagePt = { x: pt.x, y: pt.y - TOP_BAR_H };
		const nextHover = computeDropHover({
			panes: solved.paneList,
			point: stagePt,
			tabBarHeight: TAB_BAR_H,
			panePadding: 4,
			borderWidth: 1,
			gap: STAGE_GAP,
			minPaneW: MIN_PANE_W,
			minPaneH: MIN_PANE_H,
			sourcePaneId: activeDrag.sourcePaneId,
			dragMode: activeDrag.mode,
			measureTabStrip: measureTabStripForCore
		});
		dropHover = nextHover;
		if (nextHover && nextHover.ghostRect) {
			startGhostLerp(nextHover.ghostRect, Boolean(nextHover.blocked), nextHover.kind);
		} else {
			ghostRect = null;
		}
	}

	function onStagePointerUp() {
		if (pendingDrag && !activeDrag) {
			cancelDrag();
			return;
		}
		if (!activeDrag) return;
		const drag = activeDrag;
		const hover = dropHover;
		cancelDrag();

		if (!hover) return;
		if (hover.blocked) {
			triggerPaneShake(hover.pane.id);
			return;
		}
		const res = commitPointerDrop(activeWorkspace.config, drag, hover);
		if (res.changed) {
			commitLayout(res.config, 'pointer', res.activeViewId);
		}
	}

	// Host root attachment (discovers QtWayland stage.turtleSurfaceHost without globalThis)
	function bindStageRoot(node) {
		const found = discoverHostFromNode(node);
		if (!found) return;
		let unsub = null;
		untrack(() => {
			if (host === found) return;
			host = found;
			views = {};
			workspaces = [
				{ id: 'desk-1', name: 'Desk 1', config: { root: undefined }, focusedViewId: '' },
				{ id: 'desk-2', name: 'Desk 2', config: { root: undefined }, focusedViewId: '' }
			];
			activeWorkspaceId = 'desk-1';
			pinTabs = [];
			pinActiveTab = null;
			pinOpen = false;
			layoutRevision += 1;
			if (typeof found.subscribe === 'function') {
				unsub = found.subscribe({
					onWindowAdded: (id, title, appId) => {
						addViewToLayout(id, title, appId, 'wayland', undefined, 'pointer');
					},
					onWindowTitleChanged: (id, title) => {
						if (views[id]) views[id].title = title;
					},
					onWindowRemoved: (id) => {
						removeViewInternal(id, 'pointer');
					},
					onWindowFocused: (id) => {
						if (activeWorkspace) activeWorkspace.focusedViewId = id;
					}
				});
			}
		});
		return () => {
			if (unsub) unsub();
		};
	}

	function bindStageLayer(node) {
		stageNode = node;
		return () => {
			if (stageNode === node) stageNode = null;
		};
	}

	// Keyboard shortcuts (ADR-0003 & ADR-0011 — always instant!)
	function handleKeyDown(ev) {
		const key = ev.key;
		if (key === 'Escape') {
			if (activeDrag || pendingDrag) {
				cancelDrag();
				return;
			}
			if (confirmClosePane) {
				confirmClosePane = null;
				return;
			}
			if (pinOpen && pinChassis === 'modal') {
				pinOpen = false;
				return;
			}
		}

		if (!ev.altKey || !activeWorkspace) return;
		const k = (key || '').toLowerCase();
		const focused = activeWorkspace.focusedViewId;

		// Pin Overlay shortcuts
		if (k === '/' && !ev.shiftKey) {
			pinOpen = !pinOpen;
			return;
		}
		if (k === 'p' && ev.shiftKey) {
			pinChassis = pinChassis === 'modal' ? 'dock' : 'modal';
			if (!pinOpen && pinTabs.length > 0) pinOpen = true;
			return;
		}
		if (k === 'p' && !ev.shiftKey && focused) {
			pinView(focused);
			return;
		}
		if (k === 'm' && focused) {
			toggleMaximize(focused, 'keyboard');
			return;
		}
		if (k === 'w' && focused) {
			closeView(focused, 'keyboard');
			return;
		}

		// Directional focus & resize nudge (keyboard -> instant)
		const dirMap = {
			h: 'left',
			arrowleft: 'left',
			l: 'right',
			arrowright: 'right',
			k: 'up',
			arrowup: 'up',
			j: 'down',
			arrowdown: 'down'
		};
		const dir = dirMap[k];
		if (!dir || !focused || !activeWorkspace.config.root) return;

		if (ev.shiftKey) {
			const axis = dir === 'left' || dir === 'right' ? 'horizontal' : 'vertical';
			const delta = dir === 'right' || dir === 'down' ? 0.05 : -0.05;
			const next = nudgeActivePaneSizeInLayout(activeWorkspace.config, focused, axis, delta);
			if (next) commitLayout(next, 'keyboard', focused);
		} else {
			const nextFocus = focusAdjacentPaneInLayout(activeWorkspace.config, focused, dir);
			if (nextFocus) focusView(nextFocus);
		}
	}

	function cycleMotion() {
		motionMode = motionMode === 'full' ? 'reduced' : motionMode === 'reduced' ? 'none' : 'full';
	}

	function cycleBackdrop() {
		backdropIdx = (backdropIdx + 1) % BACKDROPS.length;
	}

	onMount(() => {
		viewport = readSafeViewport();
		const stopResize = onViewportResize(() => {
			viewport = readSafeViewport();
			schedulePillSync(false);
		});
		const stopKeys = onWindowKeyDown(handleKeyDown);
		const stopMounts = onMountCountChange((vid, count) => {
			mountCounts = { ...mountCounts, [vid]: count };
		});
		const clockTimer = setInterval(() => {
			tickClock = formatClock();
		}, 15000);

		schedulePillSync(false);

		return () => {
			stopResize();
			stopKeys();
			stopMounts();
			clearInterval(clockTimer);
			cancelReflow();
			if (ghostRaf) cancelAnimationFrame(ghostRaf);
			if (shakeRaf) cancelAnimationFrame(shakeRaf);
		};
	});
</script>

<box {@attach bindStageRoot} class="relative w-full h-full {backdrop.rootBg} overflow-hidden flex flex-col">
	{#if backdrop.tint}
		<box class="absolute inset-0 {backdrop.tint}" />
	{/if}

	<!-- Top control strip (matches flat-layout-motion_mockup.html) -->
	<box class="relative z-10 w-full h-[40px] {palette.barBg} border-b {palette.borderSubtle} px-2.5 flex flex-row items-center justify-between gap-2">
		<!-- Left: Workspaces + Spawn -->
		<box class="flex flex-row items-center gap-1.5">
			{#each workspaces as ws (ws.id)}
				<button
					class="px-2 py-1 rounded border {ws.id === activeWorkspaceId ? palette.accentBg + ' ' + palette.accentBorder : palette.controlBg + ' ' + palette.borderSubtle + ' ' + palette.controlHoverBg}"
					onclick={() => switchWorkspace(ws.id)}
				>
					<text class="text-[11px] font-medium {ws.id === activeWorkspaceId ? palette.accentText : palette.muted}">
						{ws.name}
					</text>
				</button>
			{/each}
			<button
				class="px-1.5 py-1 rounded border {palette.controlBg} {palette.borderSubtle} {palette.controlHoverBg}"
				onclick={addWorkspace}
			>
				<text class="text-[11px] {palette.muted}">+</text>
			</button>

			<box class="w-[1px] h-[16px] bg-[#5e5854]/35 mx-1" />

			<button
				class="px-2 py-1 rounded border {palette.controlBg} {palette.borderSubtle} {palette.controlHoverBg}"
				onclick={() => spawnApp('kitty')}
			>
				<text class="text-[11px] {palette.fg}">+ Kitty</text>
			</button>
			<button
				class="px-2 py-1 rounded border {palette.controlBg} {palette.borderSubtle} {palette.controlHoverBg}"
				onclick={() => spawnApp('foot')}
			>
				<text class="text-[11px] {palette.fg}">+ Foot</text>
			</button>
			<button
				class="px-2 py-1 rounded border {palette.controlBg} {palette.borderSubtle} {palette.controlHoverBg}"
				onclick={() => spawnApp('client')}
			>
				<text class="text-[11px] {palette.fg}">+ Client</text>
			</button>
		</box>

		<!-- Right: Material / Backdrop / Motion / Slow-mo / PinOverlay / Status -->
		<box class="flex flex-row items-center gap-1.5">
			<button
				class="px-2 py-1 rounded border {material === 'glass' ? palette.accentBg + ' ' + palette.accentBorder : palette.controlBg + ' ' + palette.borderSubtle}"
				onclick={() => (material = material === 'solid' ? 'glass' : 'solid')}
			>
				<text class="text-[11px] {material === 'glass' ? palette.accentText : palette.muted}">
					{material === 'glass' ? 'Glass' : 'Solid'}
				</text>
			</button>

			<button
				class="px-2 py-1 rounded border {palette.controlBg} {palette.borderSubtle} {palette.controlHoverBg}"
				onclick={cycleBackdrop}
			>
				<text class="text-[11px] {palette.muted}">{backdrop.label}</text>
			</button>

			<button
				class="px-2 py-1 rounded border {palette.controlBg} {palette.borderSubtle} {palette.controlHoverBg}"
				onclick={cycleMotion}
			>
				<text class="text-[11px] {palette.muted}">Motion: {motionMode}</text>
			</button>

			<button
				class="px-2 py-1 rounded border {slowMo ? palette.accentBg + ' ' + palette.accentBorder : palette.controlBg + ' ' + palette.borderSubtle}"
				onclick={() => (slowMo = !slowMo)}
			>
				<text class="text-[11px] {slowMo ? palette.accentText : palette.muted}">{slowMo ? '0.25×' : '1×'}</text>
			</button>

			<button
				class="px-2 py-1 rounded border {pinOpen ? palette.accentBg + ' ' + palette.accentBorder : palette.controlBg + ' ' + palette.borderSubtle}"
				onclick={() => (pinOpen = !pinOpen)}
			>
				<text class="text-[11px] {pinOpen ? palette.accentText : palette.fg}">
					Pins ({pinTabs.length})
				</text>
			</button>

			<box class="px-2 py-1 rounded {palette.controlBg} border {palette.borderSubtle}">
				<text class="text-[10px] {palette.dim}">
					{isWaylandHost ? 'QtWayland' : 'Web'} · {renderedPanes.length}p · {tickClock}
				</text>
			</box>
		</box>
	</box>

	<!-- Main stage (flat 3-layer stage + overlay layers) -->
	<box
		{@attach bindStageLayer}
		class="relative w-full flex-1 overflow-hidden"
		onpointermove={onStagePointerMove}
		onpointerup={onStagePointerUp}
	>
		{#if renderedPanes.length === 0}
			<box class="w-full h-full flex flex-col items-center justify-center gap-2">
				<text class="text-[13px] {palette.muted}">
					{isWaylandHost ? 'Waiting for Wayland clients on WAYLAND_DISPLAY...' : 'Empty workspace'}
				</text>
				<text class="text-[11px] {palette.dim}">
					Click + Kitty / + Foot / + Client, or unpin a carried tab from Pins (Alt+/).
				</text>
			</box>
		{/if}

		<!-- Layer 0.5: Retiring pane ghosts (TRL-20) -->
		{#each retiringGhosts as ghost (ghost.id)}
			<box
				class="{rectClass(ghost.rect)} rounded-lg {palette.paneBg} border {palette.borderSubtle} overflow-hidden flex flex-col"
				opacity={Math.max(0, 1 - ghost.progress)}
			>
				<box class="w-full h-[30px] {palette.paneHeaderBg} border-b {palette.borderSubtle} px-2.5 flex flex-row items-center">
					<text class="text-[11px] {palette.dim}">{ghost.title}</text>
				</box>
			</box>
		{/each}

		<!-- Layer 1: Flat keyed pane chrome with clipping reflow wrapper -->
		{#each renderedPanes as item (item.id)}
			<box class="{rectClass(item.wrapRect)} overflow-hidden">
				<box
					class="{sizeClass(item.innerW, item.innerH)} rounded-lg {palette.paneBg} border {item.isShaking ? palette.borderDanger : item.isFocused ? palette.borderFocus : palette.borderPane} overflow-hidden flex flex-col"
					onpointerdown={() => focusView(item.activeTabId)}
				>
					<!-- Tab bar (transparent inactive tabs, sliding active pill, ghost header controls) -->
					<box class="w-full h-[30px] {palette.paneHeaderBg} border-b {palette.borderSubtle} px-1.5 flex flex-row items-center justify-between gap-1">
						<!-- Tab strip + sliding active-tab pill -->
						<box {@attach bindTabStrip(item.id)} class="relative flex flex-row items-center gap-1 overflow-hidden h-[24px]">
							{#if pillBoxes[item.id]}
								<box
									class="absolute left-[{Math.round(pillBoxes[item.id].x)}px] top-0 w-[{Math.round(pillBoxes[item.id].w)}px] h-[24px] rounded {palette.activePillBg}"
								/>
							{/if}
							{#each item.tabs as tab (tab.viewId)}
								<box
									{@attach bindTabItem(item.id, tab.viewId)}
									class="relative z-10 h-[24px] px-2 rounded flex flex-row items-center gap-1.5 bg-transparent {tab.isDragging ? 'opacity-35' : ''}"
									onpointerdown={(ev) => beginPendingDrag('tab', item.pane, [tab.viewId], tab.viewId, tab.title, ev)}
								>
									<button onclick={() => selectPaneTab(item.pane, tab.index)}>
										<text class="text-[11px] {tab.isActive ? palette.fg : palette.muted}">
											{tab.title}
										</text>
									</button>
									<button
										class="w-[16px] h-[16px] flex items-center justify-center rounded hover:bg-[#5e5854]/30"
										onclick={() => closeView(tab.viewId, 'pointer')}
									>
										<text class="text-[10px] {tab.isActive ? palette.muted : palette.dim}">×</text>
									</button>
								</box>
							{/each}
						</box>

						<!-- Spacer: drag whole group from here (ADR-0010 §3) -->
						<box
							class="flex-1 h-[24px]"
							onpointerdown={(ev) =>
								beginPendingDrag(
									'group',
									item.pane,
									item.pane.config.tabs,
									item.activeTabId,
									item.tabCount + ' tabs',
									ev
								)}
						/>

						<!-- Ghost header actions (+ tab, Pin, Split H, Split V, Max, Close Group) -->
						<box class="flex flex-row items-center gap-0.5">
							<button
								class="px-1.5 py-0.5 rounded {palette.controlHoverBg}"
								onclick={() => addTabToPane(item.pane, 'client')}
							>
								<text class="text-[11px] {palette.dim}">+</text>
							</button>
							<button
								class="px-1.5 py-0.5 rounded {palette.controlHoverBg}"
								onclick={() => pinView(item.activeTabId)}
							>
								<text class="text-[10px] {palette.dim}">Pin</text>
							</button>
							<button
								class="px-1.5 py-0.5 rounded {palette.controlHoverBg}"
								onclick={() => {
									focusView(item.activeTabId);
									spawnApp('kitty', 'horizontal');
								}}
							>
								<text class="text-[10px] {palette.dim}">◫</text>
							</button>
							<button
								class="px-1.5 py-0.5 rounded {palette.controlHoverBg}"
								onclick={() => {
									focusView(item.activeTabId);
									spawnApp('foot', 'vertical');
								}}
							>
								<text class="text-[10px] {palette.dim}">⬓</text>
							</button>
							<button
								class="px-1.5 py-0.5 rounded {palette.controlHoverBg}"
								onclick={() => toggleMaximize(item.activeTabId, 'pointer')}
							>
								<text class="text-[10px] {palette.dim}">{item.isMaximized ? '❐' : '□'}</text>
							</button>
							{#if item.tabCount > 1}
								<button
									class="px-1.5 py-0.5 rounded hover:bg-[#f06a62]/20"
									onclick={() => requestClosePane(item.pane)}
								>
									<text class="text-[10px] text-[#f06a62]/80">×</text>
								</button>
							{/if}
						</box>
					</box>

					<!-- L3 Content well backdrop -->
					<box class="w-full flex-1 {palette.contentBg}" />
				</box>
			</box>
		{/each}

		<!-- Layer 2: Flat keyed View/Surface layer (keyed by immutable viewId string -> Mount: 1 guaranteed!) -->
		{#each flatViewState.ids as viewId (viewId)}
			<box
				class="{rectClass(flatViewState.byId[viewId].wrapRect)} overflow-hidden {flatViewState.byId[viewId].active ? '' : 'hidden'}"
				onpointerdown={() => focusView(viewId)}
			>
				<box class="{sizeClass(flatViewState.byId[viewId].finalRect.w, flatViewState.byId[viewId].finalRect.h)} overflow-hidden">
					{#if isWaylandHost}
						<surface {@attach getSurfaceAttachment(viewId)} class="w-full h-full overflow-hidden" />
					{:else}
						<box {@attach getSurfaceAttachment(viewId)} class="w-full h-full p-3 flex flex-col justify-between {palette.contentBg}">
							<box class="flex flex-col gap-2">
								<box class="flex flex-row items-center justify-between">
									<text class="text-[11px] font-semibold {palette.fg}">
										{flatViewState.byId[viewId].appId} · {viewId}
									</text>
									<box class="px-1.5 py-0.5 rounded bg-[#56c271]/15 border border-[#56c271]/35">
										<text class="text-[10px] text-[#56c271]">Mount: {mountCounts[viewId] || getMountCount(viewId) || 1}</text>
									</box>
								</box>
								<text class="text-[11px] {palette.muted}">{flatViewState.byId[viewId].snippet}</text>
							</box>
							<box class="flex flex-row items-center justify-between">
								<text class="text-[10px] {palette.dim}">pane={flatViewState.byId[viewId].paneId}</text>
								<text class="text-[10px] {palette.dim}">
									@{Math.round(flatViewState.byId[viewId].finalRect.x)},{Math.round(flatViewState.byId[viewId].finalRect.y)} · {Math.round(flatViewState.byId[viewId].finalRect.w)}×{Math.round(flatViewState.byId[viewId].finalRect.h)}
								</text>
							</box>
						</box>
					{/if}
				</box>
			</box>
		{/each}

		<!-- Layer 3: Resizer handles (invisible at rest, double-click equalizes) -->
		{#each solved.resizers as resizer (resizer.id)}
			<box
				class="{rectClass(resizer)} z-10 {activeResize && activeResize.resizerId === resizer.id ? 'bg-[#5ab6f8]/55' : 'bg-transparent hover:bg-[#5ab6f8]/30'}"
				onpointerdown={(ev) => onResizerDown(resizer, ev)}
				onpointermove={(ev) => onResizerMove(resizer, ev)}
				onpointerup={(ev) => onResizerUp(resizer, ev)}
				ondoubleclick={() => onResizerDblClick(resizer)}
			/>
		{/each}

		<!-- Gliding drop ghost (single rAF-lerped indicator; turns red on blocked min-size split) -->
		{#if activeDrag && ghostRect}
			<box
				class="{rectClass(ghostRect)} z-20 rounded {ghostBlocked ? 'bg-[#f06a62]/22 border-2 border-[#f06a62]' : ghostKind === 'tabbar' ? 'bg-[#5ab6f8]' : 'bg-[#5ab6f8]/18 border-2 border-[#5ab6f8]'}"
			/>
		{/if}

		<!-- Floating drag chip anchored at exact grab offset -->
		{#if activeDrag}
			<box
				class="absolute left-[{Math.round(activeDrag.clientX - activeDrag.grabOffsetX)}px] top-[{Math.round(activeDrag.clientY - TOP_BAR_H - activeDrag.grabOffsetY)}px] w-[{activeDrag.chipW}px] h-[{activeDrag.chipH}px] z-30 rounded {palette.activePillBg} border {palette.borderFocus} px-2.5 flex flex-row items-center justify-between"
			>
				<text class="text-[11px] font-medium {palette.fg}">{activeDrag.title}</text>
				{#if activeDrag.mode === 'group'}
					<text class="text-[10px] {palette.accentText}">group</text>
				{/if}
			</box>
		{/if}

		<!-- Persistent two-chassis Pin Overlay (ADR-0011) -->
		<PinOverlay
			open={pinOpen}
			chassis={pinChassis}
			dockWidth={pinDockWidth}
			tabs={pinTabs}
			activeTab={pinActiveTab}
			{views}
			{mountCounts}
			{isWaylandHost}
			{palette}
			stageViewport={fullStageViewport}
			onClose={() => (pinOpen = false)}
			onToggleChassis={() => (pinChassis = pinChassis === 'modal' ? 'dock' : 'modal')}
			onSelectTab={(id) => (pinActiveTab = id)}
			onUnpin={unpinView}
			onCloseTab={(id) => closeView(id, 'pointer')}
			onDockWidthChange={(w) => (pinDockWidth = w)}
		/>

		<!-- Close-group confirmation alertdialog (ADR-0010 §4) -->
		{#if confirmClosePane}
			<box class="absolute inset-0 bg-[#000000]/50 z-40 flex items-center justify-center">
				<box class="w-[340px] rounded-lg {palette.overlayCardBg} border {palette.borderPane} p-4 flex flex-col gap-3">
					<text class="text-[13px] font-semibold {palette.fg}">
						Close {confirmClosePane.tabCount} tabs in this pane?
					</text>
					<text class="text-[11px] {palette.muted}">
						Closing this tab group removes all {confirmClosePane.tabCount} tabs from the workspace.
					</text>
					<button
						class="flex flex-row items-center gap-2 py-1"
						onclick={() => (dontShowAgainChecked = !dontShowAgainChecked)}
					>
						<box class="w-[14px] h-[14px] rounded border {dontShowAgainChecked ? palette.accentBg + ' ' + palette.accentBorder : palette.borderPane} flex items-center justify-center">
							{#if dontShowAgainChecked}
								<text class="text-[10px] {palette.accentText}">✓</text>
							{/if}
						</box>
						<text class="text-[11px] {palette.muted}">Don't show this again</text>
					</button>
					<box class="flex flex-row items-center justify-end gap-2">
						<button
							class="px-3 py-1 rounded border {palette.controlBg} {palette.borderSubtle} {palette.controlHoverBg}"
							onclick={() => (confirmClosePane = null)}
						>
							<text class="text-[11px] {palette.fg}">Cancel</text>
						</button>
						<button
							class="px-3 py-1 rounded bg-[#f06a62]/20 border border-[#f06a62]/60 hover:bg-[#f06a62]/30"
							onclick={() => {
								if (dontShowAgainChecked) skipCloseGroupConfirm = true;
								executeClosePane(confirmClosePane.paneId);
							}}
						>
							<text class="text-[11px] text-[#f06a62]">Close Group</text>
						</button>
					</box>
				</box>
			</box>
		{/if}
	</box>
</box>
