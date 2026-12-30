// Pure formula-motion parity samples shared between Node and Qt (QML/QV4).
import {
	computeClippedReflowBox,
	computePaneEntryFromRect,
	computeReflowTransform,
	computeShakeOffset,
	computeTabFlipDeltas,
	contentRectForPane,
	createSpringRectState,
	easeLayout,
	easeOutExpo,
	easeTab,
	lerpRect,
	resolveAnimationLeaf,
	sampleDerivedTokens,
	horizonGeometrySheet,
	springParamsForCurve,
	stepSpringRect
} from '../../src/vendor/formula-motion.js'

function r4(n) {
	if (typeof n !== 'number' || !isFinite(n)) return 0
	var v = Number(n.toFixed(4))
	return Object.is ? (Object.is(v, -0) ? 0 : v) : v === 0 ? 0 : v
}

function snapRect(rect) {
	return { x: r4(rect.x), y: r4(rect.y), w: r4(rect.w), h: r4(rect.h) }
}

function snapState(st) {
	return {
		x: r4(st.x),
		y: r4(st.y),
		w: r4(st.w),
		h: r4(st.h),
		vx: r4(st.vx),
		vy: r4(st.vy),
		vw: r4(st.vw),
		vh: r4(st.vh)
	}
}

export function runFormulaMotionParitySuite() {
	var ts = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]
	var curves = []
	for (var i = 0; i < ts.length; i++) {
		curves.push([r4(easeOutExpo(ts[i])), r4(easeLayout(ts[i])), r4(easeTab(ts[i]))])
	}

	var from = { x: 100, y: 20, w: 300, h: 400 }
	var to = { x: 0, y: 20, w: 500, h: 300 }
	var tf = computeReflowTransform(from, to, 0.35)
	var boxes = []
	var ps = [0, 0.5, 1]
	for (var j = 0; j < ps.length; j++) {
		var b = computeClippedReflowBox(from, to, ps[j])
		boxes.push({ x: r4(b.x), y: r4(b.y), w: r4(b.w), h: r4(b.h), active: b.active })
	}
	var shakeSamples = [0, 0.1, 0.3, 0.6, 0.9, 1].map(function (p) {
		return r4(computeShakeOffset(p, 5))
	})
	var lrMid = lerpRect({ x: 0, y: 10, w: 100, h: 80 }, { x: 120, y: 30, w: 240, h: 160 }, 0.016, 24, 0.5)
	var lrSnap = lerpRect({ x: 119.7, y: 30.2, w: 239.9, h: 160 }, { x: 120, y: 30, w: 240, h: 160 }, 0.016, 24, 0.5)

	var st = createSpringRectState({ x: 0, y: 10, w: 400, h: 300 })
	for (var k = 0; k < 5; k++) {
		st = stepSpringRect(st, { x: 200, y: 10, w: 400, h: 300 }, 0.016, springParamsForCurve('springLayout')).state
	}
	var retarget = stepSpringRect(st, { x: 350, y: 40, w: 300, h: 260 }, 0.016, springParamsForCurve('springLayout'))

	var flipMap = computeTabFlipDeltas(
		new Map([['a', 10], ['b', 110], ['c', 210]]),
		new Map([['a', 10.4], ['b', 60], ['c', 260]])
	)
	var flipPairs = []
	flipMap.forEach(function (v, key) { flipPairs.push([key, r4(v)]) })

	return JSON.stringify({
		curves: curves,
		reflow: {
			tx: r4(tf.tx),
			ty: r4(tf.ty),
			clipRight: r4(tf.clipRight),
			clipBottom: r4(tf.clipBottom),
			active: tf.active
		},
		clippedBoxes: boxes,
		shakeSamples: shakeSamples,
		lerp: {
			mid: { rect: snapRect(lrMid.rect), settled: lrMid.settled },
			snap: { rect: snapRect(lrSnap.rect), settled: lrSnap.settled }
		},
		springRetarget: {
			rect: snapRect(retarget.rect),
			vx: r4(retarget.state.vx),
			settled: retarget.settled,
			state: snapState(retarget.state)
		},
		tree: [
			resolveAnimationLeaf('panesIn', 'full', 'pointer'),
			resolveAnimationLeaf('panesIn', 'full', 'keyboard'),
			resolveAnimationLeaf('panesIn', 'reduced', 'pointer'),
			resolveAnimationLeaf('overlaysIn', 'reduced', 'pointer'),
			resolveAnimationLeaf('panesOut', 'full', 'pointer')
		],
		panesInEntry: {
			rightFrom: snapRect(computePaneEntryFromRect({ x: 512, y: 6, w: 494, h: 600 }, 'right', 0.16)),
			bottomFrom: snapRect(computePaneEntryFromRect({ x: 6, y: 312, w: 1000, h: 294 }, 'bottom', 0.16))
		},
		contentRect: snapRect(contentRectForPane({ x: 7, y: 7, w: 710, h: 886 })),
		tokens: sampleDerivedTokens(horizonGeometrySheet),
		flip: flipPairs,
		geometryFormulaCount: horizonGeometrySheet.formulaCount
	})
}
