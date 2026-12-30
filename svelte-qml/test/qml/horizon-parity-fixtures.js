// Pure ES2016 parity fixture runner shared between Node and Qt (ADR-0012).
import {
	addPaneToLayout,
	applySplitRatio,
	canSplitRect,
	clampSplitRatio,
	commitDropHover,
	computeClippedReflowBox,
	computeDropHover,
	computeLayoutRects,
	computePaneEntryFromRect,
	computeReflowTransform,
	computeShakeOffset,
	computeTabFlipDeltas,
	computeTabInsertSlot,
	contentRectForPane,
	createSpringRectState,
	easeLayout,
	easeOutExpo,
	easeTab,
	ensureTabGroupIds,
	equalizeSplitRatio,
	evaluateSpring,
	GHOST_LERP_SPEED,
	hitTestLayout,
	inferPaneEntrySide,
	lerpRect,
	minSpanForNode,
	moveActiveTabInLayout,
	nudgeSplitRatio,
	pointerToSplitRatio,
	programmaticScrollBehavior,
	reflowTransformStyle,
	removeViewFromLayout,
	resolveAnimationLeaf,
	resolveEffectiveMotion,
	roundSplitRatio,
	selectAdjacentTabInLayout,
	SHAKE_DURATION_MS,
	shouldAnimateLayout,
	shouldAnimateTab,
	SPRING_LAYOUT,
	SPRING_RUBBER,
	SPRING_TAB,
	springDampingRatio,
	springFromResponse,
	stepSpringRect,
	splitBoundsForIndex,
	splitFibonacciNewPaneInLayout,
	splitNewPaneInLayout
} from '../../src/vendor/horizon-core.js';

function mulberry32(seed) {
	var a = seed >>> 0;
	return function () {
		a = (a + 0x6d2b79f5) >>> 0;
		var t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function r4(n) {
	if (typeof n !== 'number' || !isFinite(n)) return 0;
	var v = Number(n.toFixed(4));
	return Object.is ? (Object.is(v, -0) ? 0 : v) : v === 0 ? 0 : v;
}

function snapRect(rect) {
	return { x: r4(rect.x), y: r4(rect.y), w: r4(rect.w), h: r4(rect.h) };
}

function snapSolved(solved) {
	var panes = [];
	for (var i = 0; i < solved.paneList.length; i++) {
		var p = solved.paneList[i];
		panes.push({
			id: p.id,
			depth: p.depth,
			tabs: p.config.tabs.slice(),
			active: p.config.activeTabIndex,
			x: r4(p.x),
			y: r4(p.y),
			w: r4(p.w),
			h: r4(p.h)
		});
	}
	var resizers = [];
	for (var j = 0; j < solved.resizers.length; j++) {
		var rz = solved.resizers[j];
		resizers.push({
			id: rz.id,
			dir: rz.direction,
			ratio: r4(rz.ratio),
			min: r4(rz.minRatio),
			max: r4(rz.maxRatio),
			x: r4(rz.x),
			y: r4(rz.y),
			w: r4(rz.w),
			h: r4(rz.h)
		});
	}
	return { panes: panes, resizers: resizers };
}

function buildSevenPaneTree() {
	return {
		direction: 'horizontal',
		splitPoints: [0.3, 0.7],
		views: [
			{
				direction: 'vertical',
				splitPoints: [0.5],
				views: [
					{ id: 'p0', tabs: ['v0'], activeTabIndex: 0 },
					{ id: 'p1', tabs: ['v1'], activeTabIndex: 0 }
				]
			},
			{
				direction: 'vertical',
				splitPoints: [0.4, 0.75],
				views: [
					{ id: 'p2', tabs: ['v2', 'v2b'], activeTabIndex: 0 },
					{ id: 'p3', tabs: ['v3'], activeTabIndex: 0 },
					{ id: 'p4', tabs: ['v4'], activeTabIndex: 0 }
				]
			},
			{
				direction: 'vertical',
				splitPoints: [0.55],
				views: [
					{ id: 'p5', tabs: ['v5'], activeTabIndex: 0 },
					{ id: 'p6', tabs: ['v6'], activeTabIndex: 0 }
				]
			}
		]
	};
}

function buildFourteenPaneTree() {
	return {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [buildSevenPaneTree(), {
			direction: 'horizontal',
			splitPoints: [0.3, 0.7],
			views: [
				{
					direction: 'vertical',
					splitPoints: [0.5],
					views: [
						{ id: 'q0', tabs: ['w0'], activeTabIndex: 0 },
						{ id: 'q1', tabs: ['w1'], activeTabIndex: 0 }
					]
				},
				{
					direction: 'vertical',
					splitPoints: [0.33, 0.66],
					views: [
						{ id: 'q2', tabs: ['w2'], activeTabIndex: 0 },
						{ id: 'q3', tabs: ['w3'], activeTabIndex: 0 },
						{ id: 'q4', tabs: ['w4'], activeTabIndex: 0 }
					]
				},
				{
					direction: 'vertical',
					splitPoints: [0.5],
					views: [
						{ id: 'q5', tabs: ['w5'], activeTabIndex: 0 },
						{ id: 'q6', tabs: ['w6'], activeTabIndex: 0 }
					]
				}
			]
		}]
	};
}

function collectAllViewIds(root) {
	var out = [];
	function walk(node) {
		if (!node) return;
		if (node.splitPoints) {
			for (var i = 0; i < node.views.length; i++) walk(node.views[i]);
		} else {
			for (var j = 0; j < node.tabs.length; j++) out.push(node.tabs[j]);
		}
	}
	walk(root);
	return out;
}

export function runHorizonParitySuite() {
	// 1. Solver fixtures
	var single = { id: 'solo', tabs: ['t0'], activeTabIndex: 0 };
	var twoH = {
		direction: 'horizontal',
		splitPoints: [0.42],
		views: [
			{ id: 'h0', tabs: ['a', 'b'], activeTabIndex: 0 },
			{ id: 'h1', tabs: ['c'], activeTabIndex: 0 }
		]
	};
	var threeV = {
		direction: 'vertical',
		splitPoints: [0.25, 0.7],
		views: [
			{ id: 'v0', tabs: ['x0'], activeTabIndex: 0 },
			{ id: 'v1', tabs: ['x1'], activeTabIndex: 0 },
			{ id: 'v2', tabs: ['x2'], activeTabIndex: 0 }
		]
	};
	var seven = buildSevenPaneTree();
	var fourteen = buildFourteenPaneTree();

	var opts = { gap: 6, outerPadding: 6, minPaneW: 140, minPaneH: 90 };
	var sSingle = computeLayoutRects(single, { width: 800, height: 600 }, opts);
	var sTwoH = computeLayoutRects(twoH, { width: 1006, height: 500 }, opts);
	var sThreeV = computeLayoutRects(threeV, { width: 640, height: 912 }, opts);
	var sSeven = computeLayoutRects(seven, { width: 1280, height: 800 }, opts);
	var sFourteen = computeLayoutRects(fourteen, { width: 1920, height: 1080 }, opts);
	var sNarrow = computeLayoutRects(seven, { width: 220, height: 180 }, opts);

	var contentRects = [];
	for (var ci = 0; ci < sSeven.paneList.length; ci++) {
		contentRects.push(
			snapRect(
				contentRectForPane(sSeven.paneList[ci], {
					panePadding: 0,
					borderWidth: 1,
					tabBarHeight: 28,
					headerGap: 0
				})
			)
		);
	}

	var solver = {
		single: snapSolved(sSingle),
		twoH: snapSolved(sTwoH),
		threeV: snapSolved(sThreeV),
		seven: snapSolved(sSeven),
		fourteen: snapSolved(sFourteen),
		narrow: snapSolved(sNarrow),
		contentRects: contentRects,
		minSpans: [
			minSpanForNode(seven, true, opts),
			minSpanForNode(seven, false, opts),
			minSpanForNode(fourteen, true, opts),
			minSpanForNode(fourteen, false, opts)
		],
		canSplit: [
			canSplitRect(sTwoH.paneList[0], 'left', opts),
			canSplitRect(sTwoH.paneList[0], 'top', opts),
			canSplitRect({ x: 0, y: 0, w: 200, h: 200 }, 'right', opts),
			canSplitRect({ x: 0, y: 0, w: 200, h: 190 }, 'bottom', opts)
		]
	};

	// 2. Hit-testing grid
	var hits = [];
	var xs = [-10, 15, 200, 410, 700, 995, 1100];
	var ys = [-5, 12, 80, 250, 480, 520];
	for (var xi = 0; xi < xs.length; xi++) {
		for (var yi = 0; yi < ys.length; yi++) {
			var h = hitTestLayout(sTwoH.paneList, { x: xs[xi], y: ys[yi] }, {
				panePadding: 0,
				borderWidth: 1,
				tabBarHeight: 28
			});
			hits.push(h ? h.kind + ':' + h.paneId + (h.side ? ':' + h.side : '') : 'none');
		}
	}

	// 3. Drop decisions
	var lockedTree = { id: 'lk', tabs: ['lz'], activeTabIndex: 0, locked: true };
	var sLocked = computeLayoutRects(lockedTree, { width: 400, height: 300 }, opts);
	var stripRect = { x: 430, y: 7, w: 300, h: 28 };
	var tabRects = [
		{ x: 430, y: 7, w: 80, h: 28 },
		{ x: 514, y: 7, w: 90, h: 28 }
	];
	var dhBase = {
		panes: sTwoH.paneList,
		sourceTabGroup: twoH.views[0],
		dragMode: 'tab',
		dragTabCount: 1,
		panePadding: 0,
		borderWidth: 1,
		tabBarHeight: 28,
		gap: 6,
		minPaneW: 140,
		minPaneH: 90,
		canDropSide: function () { return true; }
	};
	function snapDrop(d) {
		if (!d) return null;
		return {
			paneId: d.pane.id,
			kind: d.kind,
			tabIndex: d.tabIndex === undefined ? null : d.tabIndex,
			side: d.side === undefined ? null : d.side,
			blocked: d.blocked,
			ghost: snapRect(d.ghostRect)
		};
	}
	var drops = {
		slot0: computeTabInsertSlot(440, stripRect, tabRects, 430),
		slot1: computeTabInsertSlot(530, stripRect, tabRects, 430),
		slotEnd: computeTabInsertSlot(680, stripRect, tabRects, 430),
		tabbar: snapDrop(computeDropHover({
			panes: dhBase.panes, point: { x: 530, y: 12 }, sourceTabGroup: dhBase.sourceTabGroup,
			dragMode: 'tab', dragTabCount: 1, panePadding: 0, borderWidth: 1, tabBarHeight: 28,
			gap: 6, minPaneW: 140, minPaneH: 90, canDropSide: dhBase.canDropSide,
			measureTabStrip: function () { return { stripRect: stripRect, tabRects: tabRects }; }
		})),
		edgeAllowed: snapDrop(computeDropHover({
			panes: dhBase.panes, point: { x: 980, y: 250 }, sourceTabGroup: dhBase.sourceTabGroup,
			dragMode: 'tab', dragTabCount: 1, panePadding: 0, borderWidth: 1, tabBarHeight: 28,
			gap: 6, minPaneW: 140, minPaneH: 90, canDropSide: dhBase.canDropSide
		})),
		edgeBlockedDepth: snapDrop(computeDropHover({
			panes: dhBase.panes, point: { x: 980, y: 250 }, sourceTabGroup: dhBase.sourceTabGroup,
			dragMode: 'tab', dragTabCount: 1, panePadding: 0, borderWidth: 1, tabBarHeight: 28,
			gap: 6, minPaneW: 140, minPaneH: 90, canDropSide: function () { return false; }
		})),
		selfGroupBlocked: snapDrop(computeDropHover({
			panes: dhBase.panes, point: { x: 20, y: 250 }, sourceTabGroup: dhBase.sourceTabGroup,
			dragMode: 'group', dragTabCount: 2, panePadding: 0, borderWidth: 1, tabBarHeight: 28,
			gap: 6, minPaneW: 140, minPaneH: 90, canDropSide: dhBase.canDropSide
		})),
		centerMerge: snapDrop(computeDropHover({
			panes: dhBase.panes, point: { x: 700, y: 250 }, sourceTabGroup: dhBase.sourceTabGroup,
			dragMode: 'tab', dragTabCount: 1, panePadding: 0, borderWidth: 1, tabBarHeight: 28,
			gap: 6, minPaneW: 140, minPaneH: 90, canDropSide: dhBase.canDropSide
		})),
		lockedNull: snapDrop(computeDropHover({
			panes: sLocked.paneList, point: { x: 200, y: 150 }, sourceTabGroup: dhBase.sourceTabGroup,
			dragMode: 'tab', dragTabCount: 1, panePadding: 0, borderWidth: 1, tabBarHeight: 28,
			gap: 6, minPaneW: 140, minPaneH: 90, canDropSide: dhBase.canDropSide
		}))
	};

	// 3b. commitDropHover mutations
	var cdReorderPane = { id: 'cdr', tabs: ['rt0', 'rt1', 'rt2'], activeTabIndex: 0 };
	var cdReorderCfg = { root: cdReorderPane };
	var cdReorderS = computeLayoutRects(cdReorderCfg.root, { width: 600, height: 400 }, opts);
	var cdReorderRes = commitDropHover({
		config: cdReorderCfg, source: cdReorderPane,
		hover: { pane: cdReorderS.paneList[0], kind: 'tabbar', tabIndex: 3, ghostRect: { x: 0, y: 0, w: 3, h: 28 }, blocked: false },
		tabIds: ['rt0'], activeTabId: 'rt0'
	});

	var cdCrossSrc = { id: 'cds', tabs: ['cs0'], activeTabIndex: 0 };
	var cdCrossDst = { id: 'cdd', tabs: ['cd0', 'cd1'], activeTabIndex: 0 };
	var cdCrossCfg = { root: { direction: 'horizontal', views: [cdCrossSrc, cdCrossDst], splitPoints: [0.5] } };
	var cdCrossS = computeLayoutRects(cdCrossCfg.root, { width: 800, height: 400 }, opts);
	var cdCrossRes = commitDropHover({
		config: cdCrossCfg, source: cdCrossSrc,
		hover: { pane: cdCrossS.paneList[1], kind: 'tabbar', tabIndex: 1, ghostRect: { x: 0, y: 0, w: 3, h: 28 }, blocked: false },
		tabIds: ['cs0'], activeTabId: 'cs0'
	});

	var cdMergeA = { id: 'cma', tabs: ['ma0'], activeTabIndex: 0 };
	var cdMergeB = { id: 'cmb', tabs: ['mb0'], activeTabIndex: 0 };
	var cdMergeCfg = { root: { direction: 'horizontal', views: [cdMergeA, cdMergeB], splitPoints: [0.5] } };
	var cdMergeS = computeLayoutRects(cdMergeCfg.root, { width: 800, height: 400 }, opts);
	var cdMergeRes = commitDropHover({
		config: cdMergeCfg, source: cdMergeA,
		hover: { pane: cdMergeS.paneList[1], kind: 'center', ghostRect: { x: 400, y: 0, w: 400, h: 400 }, blocked: false },
		tabIds: ['ma0'], activeTabId: 'ma0'
	});

	var cdEdgeA = { id: 'cea', tabs: ['ea0', 'ea1'], activeTabIndex: 0 };
	var cdEdgeB = { id: 'ceb', tabs: ['eb0'], activeTabIndex: 0 };
	var cdEdgeCfg = { root: { direction: 'horizontal', views: [cdEdgeA, cdEdgeB], splitPoints: [0.5] } };
	var cdEdgeS = computeLayoutRects(cdEdgeCfg.root, { width: 800, height: 400 }, opts);
	var cdBlockedRes = commitDropHover({
		config: cdEdgeCfg, source: cdEdgeA,
		hover: { pane: cdEdgeS.paneList[1], kind: 'edge', side: 'bottom', ghostRect: { x: 400, y: 200, w: 400, h: 200 }, blocked: true },
		tabIds: ['ea1'], activeTabId: 'ea1'
	});
	var cdEdgeRes = commitDropHover({
		config: cdEdgeCfg, source: cdEdgeA,
		hover: { pane: cdEdgeS.paneList[1], kind: 'edge', side: 'bottom', ghostRect: { x: 400, y: 200, w: 400, h: 200 }, blocked: false },
		tabIds: ['ea1'], activeTabId: 'ea1'
	});

	var dropCommits = {
		reorder: { res: cdReorderRes, tabs: cdReorderPane.tabs.slice(), active: cdReorderPane.activeTabIndex },
		crossCollapse: { res: cdCrossRes, collapsed: cdCrossCfg.root === cdCrossDst, tabs: cdCrossDst.tabs.slice(), active: cdCrossDst.activeTabIndex },
		centerMerge: { res: cdMergeRes, collapsed: cdMergeCfg.root === cdMergeB, tabs: cdMergeB.tabs.slice() },
		blocked: cdBlockedRes,
		edgeSplit: { res: cdEdgeRes, solved: snapSolved(computeLayoutRects(cdEdgeCfg.root, { width: 800, height: 400 }, opts)) }
	};

	// 4. Resize fixtures
	var rzH = sTwoH.resizers[0];
	var rzV0 = sThreeV.resizers[0];
	var rzV1 = sThreeV.resizers[1];
	var resizeBounds = splitBoundsForIndex(threeV, 0);
	var resizeCopy = { direction: 'vertical', splitPoints: [0.25, 0.7], views: threeV.views };
	var applied = applySplitRatio(resizeCopy, 0, 0.99, resizeBounds);
	var resize = {
		round: [roundSplitRatio(0.123456), clampSplitRatio(-1, 0.2, 0.8), clampSplitRatio(2, 0.2, 0.8)],
		ptrH: [
			pointerToSplitRatio(rzH, -50, 6),
			pointerToSplitRatio(rzH, 503, 6),
			pointerToSplitRatio(rzH, 1200, 6)
		],
		ptrV: [
			pointerToSplitRatio(rzV0, 0, 6),
			pointerToSplitRatio(rzV0, 320, 6),
			pointerToSplitRatio(rzV1, 700, 6),
			pointerToSplitRatio(rzV1, 950, 6)
		],
		eq: [equalizeSplitRatio(rzH), equalizeSplitRatio(rzV0), equalizeSplitRatio(rzV1)],
		nudge: [
			nudgeSplitRatio(rzH, 0.05),
			nudgeSplitRatio(rzH, -0.05),
			nudgeSplitRatio(rzH, -5),
			nudgeSplitRatio(rzH, 5)
		],
		applied: { ratio: applied.ratio, changed: applied.changed, split0: resizeCopy.splitPoints[0] }
	};

	// 5. Motion math
	var ts = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
	var curves = [];
	for (var ti = 0; ti < ts.length; ti++) {
		var t = ts[ti];
		curves.push([r4(easeOutExpo(t)), r4(easeLayout(t)), r4(easeTab(t))]);
	}
	var tf0 = computeReflowTransform({ x: 100, y: 20, w: 300, h: 400 }, { x: 0, y: 20, w: 500, h: 300 }, 0.35);
	var cb0 = computeClippedReflowBox({ x: 100, y: 20, w: 300, h: 400 }, { x: 0, y: 20, w: 500, h: 300 }, 0);
	var cbMid = computeClippedReflowBox({ x: 100, y: 20, w: 300, h: 400 }, { x: 0, y: 20, w: 500, h: 300 }, 0.5);
	var cb1 = computeClippedReflowBox({ x: 100, y: 20, w: 300, h: 400 }, { x: 0, y: 20, w: 500, h: 300 }, 1);
	var lrMid = lerpRect({ x: 0, y: 10, w: 100, h: 80 }, { x: 120, y: 30, w: 240, h: 160 }, 0.016, GHOST_LERP_SPEED, 0.5);
	var lrSnap = lerpRect({ x: 119.7, y: 30.2, w: 239.9, h: 160 }, { x: 120, y: 30, w: 240, h: 160 }, 0.016, GHOST_LERP_SPEED, 0.5);
	var shakeSamples = [
		r4(computeShakeOffset(0)),
		r4(computeShakeOffset(0.1)),
		r4(computeShakeOffset(0.3)),
		r4(computeShakeOffset(0.6)),
		r4(computeShakeOffset(0.9)),
		r4(computeShakeOffset(1))
	];
	var flipMap = computeTabFlipDeltas(
		new Map([['a', 10], ['b', 110], ['c', 210]]),
		new Map([['a', 10.4], ['b', 60], ['c', 260]])
	);
	var flipPairs = [];
	flipMap.forEach(function (v, k) { flipPairs.push([k, r4(v)]); });
	var motion = {
		curves: curves,
		reflow: { tx: r4(tf0.tx), ty: r4(tf0.ty), clipRight: r4(tf0.clipRight), clipBottom: r4(tf0.clipBottom), active: tf0.active },
		reflowStyle: reflowTransformStyle(tf0),
		clippedBoxes: [
			{ x: r4(cb0.x), y: r4(cb0.y), w: r4(cb0.w), h: r4(cb0.h), active: cb0.active },
			{ x: r4(cbMid.x), y: r4(cbMid.y), w: r4(cbMid.w), h: r4(cbMid.h), active: cbMid.active },
			{ x: r4(cb1.x), y: r4(cb1.y), w: r4(cb1.w), h: r4(cb1.h), active: cb1.active }
		],
		lerp: {
			mid: { rect: snapRect(lrMid.rect), settled: lrMid.settled },
			snap: { rect: snapRect(lrSnap.rect), settled: lrSnap.settled }
		},
		shakeDuration: SHAKE_DURATION_MS,
		shakeSamples: shakeSamples,
		springs: (function () {
			var overS = springFromResponse(0.3, 1.4);
			var st = createSpringRectState({ x: 0, y: 10, w: 400, h: 300 });
			for (var si = 0; si < 5; si++) {
				st = stepSpringRect(st, { x: 200, y: 10, w: 400, h: 300 }, 0.016, SPRING_LAYOUT).state;
			}
			var ret = stepSpringRect(st, { x: 350, y: 40, w: 300, h: 260 }, 0.016, SPRING_LAYOUT);
			return {
				ratios: [
					r4(springDampingRatio(SPRING_LAYOUT)),
					r4(springDampingRatio(SPRING_TAB)),
					r4(springDampingRatio(SPRING_RUBBER)),
					r4(springDampingRatio(overS))
				],
				samples: [
					r4(evaluateSpring(0.08, SPRING_LAYOUT).position),
					r4(evaluateSpring(0.16, SPRING_LAYOUT).position),
					r4(evaluateSpring(0.16, SPRING_RUBBER).position),
					r4(evaluateSpring(0.16, overS).position)
				],
				retarget: { rect: snapRect(ret.rect), vx: r4(ret.state.vx), settled: ret.settled }
			};
		})(),
		animTree: [
			resolveAnimationLeaf('panesIn', 'full', 'pointer'),
			resolveAnimationLeaf('panesIn', 'full', 'keyboard'),
			resolveAnimationLeaf('panesIn', 'reduced', 'pointer'),
			resolveAnimationLeaf('overlaysIn', 'reduced', 'pointer'),
			resolveAnimationLeaf('panesOut', 'full', 'pointer', { panes: { enabled: false } })
		],
		panesInEntry: (function () {
			var donors = new Map([['d0', { x: 6, y: 6, w: 1000, h: 600 }]]);
			var rc = { x: 512, y: 6, w: 494, h: 600 };
			var bc = { x: 6, y: 312, w: 1000, h: 294 };
			var s1 = inferPaneEntrySide(rc, donors);
			var s2 = inferPaneEntrySide(bc, donors);
			return {
				sides: [s1, s2],
				rightFrom: snapRect(computePaneEntryFromRect(rc, s1, 0.16)),
				bottomFrom: snapRect(computePaneEntryFromRect(bc, s2, 0.16))
			};
		})(),
		flip: flipPairs,
		gates: [
			resolveEffectiveMotion('full', false),
			resolveEffectiveMotion('full', true),
			resolveEffectiveMotion('reduced', false),
			resolveEffectiveMotion('none', true),
			programmaticScrollBehavior('full'),
			programmaticScrollBehavior('reduced'),
			shouldAnimateLayout('full', 'pointer'),
			shouldAnimateLayout('full', 'keyboard'),
			shouldAnimateTab('full'),
			shouldAnimateTab('reduced')
		]
	};

	// 6. 120 seeded random layout edits + checkpoints
	var rand = mulberry32(0x5eed1234);
	var dirs = ['left', 'right', 'up', 'down'];
	var cfg = { root: { id: 'seed-0', tabs: ['sv0'], activeTabIndex: 0 } };
	var seq = 1;
	var checkpoints = [];

	for (var step = 0; step < 120; step++) {
		var viewIds = collectAllViewIds(cfg.root);
		var targetId = viewIds.length > 0 ? viewIds[Math.floor(rand() * viewIds.length)] : null;
		var op = Math.floor(rand() * 8);
		var solvedNow = computeLayoutRects(cfg.root, { width: 1200, height: 760 }, opts);

		if (op === 0 && targetId && viewIds.length < 16) {
			var dir = dirs[Math.floor(rand() * 4)];
			var nv = 'sv' + seq++;
			var res = splitNewPaneInLayout(cfg, targetId, dir, nv, { maxDepth: 5 });
			if (res.newViewId) cfg = res.config;
		} else if (op === 1 && targetId && viewIds.length < 16) {
			var fv = 'sv' + seq++;
			var fres = splitFibonacciNewPaneInLayout(cfg, targetId, fv, { maxDepth: 5 });
			if (fres.newViewId) cfg = fres.config;
		} else if (op === 2 && viewIds.length < 18) {
			cfg = addPaneToLayout(cfg, targetId, 'sv' + seq++);
		} else if (op === 3 && targetId && viewIds.length > 2) {
			cfg = removeViewFromLayout(cfg, targetId);
		} else if (op === 4 && targetId) {
			cfg = moveActiveTabInLayout(cfg, targetId, rand() < 0.5 ? -1 : 1);
		} else if (op === 5 && targetId) {
			cfg = selectAdjacentTabInLayout(cfg, targetId, rand() < 0.5 ? -1 : 1);
		} else if (op === 6 && solvedNow.resizers.length > 0) {
			var rIdx = Math.floor(rand() * solvedNow.resizers.length);
			var rzSel = solvedNow.resizers[rIdx];
			var pos = rzSel.direction === 'horizontal' ? rand() * 1200 : rand() * 760;
			var nextRatio = pointerToSplitRatio(rzSel, pos, opts.gap);
			applySplitRatio(rzSel.split, rzSel.index, nextRatio, { min: rzSel.minRatio, max: rzSel.maxRatio });
		} else if (op === 7 && solvedNow.resizers.length > 0) {
			var rIdx2 = Math.floor(rand() * solvedNow.resizers.length);
			var rzSel2 = solvedNow.resizers[rIdx2];
			var r2 = rand() < 0.5 ? equalizeSplitRatio(rzSel2) : nudgeSplitRatio(rzSel2, rand() < 0.5 ? -0.05 : 0.05);
			applySplitRatio(rzSel2.split, rzSel2.index, r2, { min: rzSel2.minRatio, max: rzSel2.maxRatio });
		}

		ensureTabGroupIds(cfg.root);
		if (step % 20 === 19) {
			var cpSolved = computeLayoutRects(cfg.root, { width: 1200, height: 760 }, opts);
			checkpoints.push({ step: step, paneCount: cpSolved.paneList.length, solved: snapSolved(cpSolved) });
		}
	}

	return JSON.stringify({
		solver: solver,
		hits: hits,
		drops: drops,
		dropCommits: dropCommits,
		resize: resize,
		motion: motion,
		checkpoints: checkpoints
	});
}

