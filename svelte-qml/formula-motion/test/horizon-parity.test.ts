import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
	contentRectForPane,
	createHorizonGeometrySheet,
	createHorizonMotionSheet,
	createSpringRectState,
	computeClippedReflowBox,
	computeShakeOffset,
	easeLayout,
	easeOutExpo,
	easeTab,
	lerpRect,
	resolveHorizonAnimationLeaf,
	sampleClippedBox,
	sampleContentRect,
	sampleCurves,
	sampleDerivedTokens,
	sampleGhost,
	samplePanesIn,
	sampleReflow,
	sampleShake,
	sampleSpring,
	sampleTabFlip,
	springParamsForCurve,
	stepSpringRect,
} from '../src/horizon/index.ts'
import type { Rect } from '../src/horizon/index.ts'

// Captured from the horizon parity suite (svelte-qml/test/qml/horizon-parity-fixtures.js
// via horizon-layout @ 608763a). Rounded to 4 decimals by the suite's r4 helper.
const expected = JSON.parse(
	readFileSync(join(import.meta.dir, 'fixtures/horizon-geometry-motion.expected.json'), 'utf8')
)
const animExpected = JSON.parse(
	readFileSync(join(import.meta.dir, 'fixtures/horizon-anim-tree-spring.expected.json'), 'utf8')
)

function r4(n: number): number {
	const v = Number(n.toFixed(4))
	return Object.is(v, -0) ? 0 : v
}

function snapRect(rect: Rect): Rect {
	return { x: r4(rect.x), y: r4(rect.y), w: r4(rect.w), h: r4(rect.h) }
}

const sheet = createHorizonMotionSheet()

describe('Horizon motion formula sheet parity', () => {
	test('compiled once with motion-v2 registry', () => {
		expect(sheet.registryVersion).toBe('motion-v2')
		expect(sheet.formulaCount).toBeGreaterThan(20)
		expect(sheet.reflow.compiled.tx.deps).toEqual(['eased', 'fromX', 'toX'])
	})

	test('curves: outExpo / layout / tab match core samples', () => {
		const ts = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]
		const actual = ts.map((t) => {
			const c = sampleCurves(sheet, t)
			return [r4(c.easeOutExpo), r4(c.easeLayout), r4(c.easeTab)]
		})
		expect(actual).toEqual(expected.motion.curves)
	})

	test('reflow transform matches computeReflowTransform', () => {
		const from = { x: 100, y: 20, w: 300, h: 400 }
		const to = { x: 0, y: 20, w: 500, h: 300 }
		const out = sampleReflow(sheet, from, to, 0.35)
		expect({
			tx: r4(out.tx),
			ty: r4(out.ty),
			clipRight: r4(out.clipRight),
			clipBottom: r4(out.clipBottom),
			active: out.active,
		}).toEqual(expected.motion.reflow)
	})

	test('clipped reflow boxes match computeClippedReflowBox endpoints and mid', () => {
		const from = { x: 100, y: 20, w: 300, h: 400 }
		const to = { x: 0, y: 20, w: 500, h: 300 }
		const actual = [0, 0.5, 1].map((p) => {
			const box = sampleClippedBox(sheet, from, to, p)
			return { x: r4(box.x), y: r4(box.y), w: r4(box.w), h: r4(box.h), active: box.active }
		})
		expect(actual).toEqual(expected.motion.clippedBoxes)
	})

	test('ghost lerp matches lerpRect mid-flight and settle', () => {
		const mid = sampleGhost(sheet, { x: 0, y: 10, w: 100, h: 80 }, { x: 120, y: 30, w: 240, h: 160 }, 0.016, 24, 0.5)
		expect({ rect: snapRect(mid.rect), settled: mid.settled }).toEqual(expected.motion.lerp.mid)

		const snap = sampleGhost(
			sheet,
			{ x: 119.7, y: 30.2, w: 239.9, h: 160 },
			{ x: 120, y: 30, w: 240, h: 160 },
			0.016,
			24,
			0.5
		)
		expect({ rect: snapRect(snap.rect), settled: snap.settled }).toEqual(
			expected.motion.lerp.snap
		)
	})

	test('shake offsets match computeShakeOffset', () => {
		const samples = [0, 0.1, 0.3, 0.6, 0.9, 1].map((p) => r4(sampleShake(sheet, p, 5)))
		expect(samples).toEqual(expected.motion.shakeSamples)
	})

	test('spring positions match evaluateSpring', () => {
		const cases: Array<[number, number, number]> = [
			[0.08, 0.26, 1],
			[0.16, 0.26, 1],
			[0.16, 0.32, 0.78],
			[0.16, 0.3, 1.4],
		]
		const samples = cases.map(([t, response, damping]) =>
			r4(sampleSpring(sheet, t, response, damping))
		)
		expect(samples).toEqual(expected.motion.springs.samples)
	})

	test('panesIn entry rects match computePaneEntryFromRect', () => {
		const right = samplePanesIn(
			sheet,
			{ x: 512, y: 6, w: 494, h: 600 },
			'right',
			0.16
		)
		const bottom = samplePanesIn(
			sheet,
			{ x: 6, y: 312, w: 1000, h: 294 },
			'bottom',
			0.16
		)
		expect(snapRect(right)).toEqual(expected.motion.panesInEntry.rightFrom)
		expect(snapRect(bottom)).toEqual(expected.motion.panesInEntry.bottomFrom)

		expect(snapRect(samplePanesIn(sheet, { x: 10, y: 20, w: 100, h: 80 }, 'left', 0.16))).toEqual({
			x: 10,
			y: 20,
			w: 16,
			h: 80,
		})
		expect(snapRect(samplePanesIn(sheet, { x: 10, y: 20, w: 100, h: 80 }, 'top', 0.16))).toEqual({
			x: 10,
			y: 20,
			w: 100,
			h: 12.8,
		})
	})

	test('full animation tree matches resolveAnimationLeaf for every leaf × tier × cause', () => {
		for (const row of animExpected.tree) {
			const actual = resolveHorizonAnimationLeaf(row.leaf, row.motion, row.cause)
			expect(actual).toEqual(row.spec)
		}
	})

	test('stateful spring step sequence matches stepSpringRect (including retarget)', () => {
		let state = createSpringRectState({ x: 0, y: 10, w: 400, h: 300 })
		for (let i = 0; i < 5; i++) {
			state = stepSpringRect(state, { x: 200, y: 10, w: 400, h: 300 }, 0.016, springParamsForCurve('springLayout')).state
		}
		const first = animExpected.springSteps[0]
		expect(snapRect(state)).toEqual({ x: first.state.x, y: first.state.y, w: first.state.w, h: first.state.h })
		expect({
			vx: r4(state.vx),
			vy: r4(state.vy),
			vw: r4(state.vw),
			vh: r4(state.vh),
		}).toEqual({ vx: first.state.vx, vy: first.state.vy, vw: first.state.vw, vh: first.state.vh })

		const steps: Array<[string, number, Rect]> = [
			['springLayout', 0.016, { x: 350, y: 40, w: 300, h: 260 }],
			['springLayout', 0.016, { x: 350, y: 40, w: 300, h: 260 }],
			['springTab', 0.016, { x: 120, y: 0, w: 96, h: 28 }],
			['springRubber', 0.04, { x: 0, y: 0, w: 120, h: 40 }],
			['springRubber', 0.016, { x: 0, y: 0, w: 120, h: 40 }],
		]
		for (let i = 0; i < steps.length; i++) {
			const [curve, dtSec, target] = steps[i]
			const res = stepSpringRect(state, target, dtSec, springParamsForCurve(curve))
			const exp = animExpected.springSteps[i + 1]
			expect({
				rect: snapRect(res.rect),
				vx: r4(res.state.vx),
				state: {
					x: r4(res.state.x),
					y: r4(res.state.y),
					w: r4(res.state.w),
					h: r4(res.state.h),
					vx: r4(res.state.vx),
					vy: r4(res.state.vy),
					vw: r4(res.state.vw),
					vh: r4(res.state.vh),
				},
				settled: res.settled,
			}).toEqual({
				rect: exp.rect,
				vx: exp.vx,
				state: exp.state,
				settled: exp.settled,
			})
			state = res.state
		}
	})

	test('resolveHorizonAnimationLeaf forwards overrides with horizon semantics', () => {
		const full = resolveHorizonAnimationLeaf('tabsMove', 'full', 'pointer', {
			tabsMove: { durationMs: 400 },
		})
		expect(full.enabled).toBe(true)
		expect(full.durationMs).toBe(400)
		expect(full.curve).toBe('tab')

		// Tab-local motion is not pointer-only: keyboard tab switches animate at full motion.
		const keyboard = resolveHorizonAnimationLeaf('tabsMove', 'full', 'keyboard', {
			tabsMove: { durationMs: 400 },
		})
		expect(keyboard.enabled).toBe(true)
		expect(keyboard.durationMs).toBe(400)

		const panesKeyboard = resolveHorizonAnimationLeaf('panesMove', 'full', 'keyboard')
		expect(panesKeyboard.enabled).toBe(false)
		expect(panesKeyboard.durationMs).toBe(0)

		const reduced = resolveHorizonAnimationLeaf('tabsMove', 'reduced', 'pointer', {
			tabsMove: { durationMs: 400 },
		})
		expect(reduced.enabled).toBe(false)
	})

	test('adapter wrappers preserve horizon signatures', () => {
		const c = sampleCurves(sheet, 0.25)
		expect([easeOutExpo(0.25), easeLayout(0.25), easeTab(0.25)]).toEqual([
			c.easeOutExpo,
			c.easeLayout,
			c.easeTab,
		])
		const from = { x: 100, y: 20, w: 300, h: 400 }
		const to = { x: 0, y: 20, w: 500, h: 300 }
		expect(computeClippedReflowBox(from, to, 0.5)).toEqual(sampleClippedBox(sheet, from, to, 0.5))
		expect(computeShakeOffset(0.1, 5)).toBe(sampleShake(sheet, 0.1, 5))
		expect(lerpRect(from, to, 0.016, 24, 0.5)).toEqual(sampleGhost(sheet, from, to, 0.016, 24, 0.5))
		expect(contentRectForPane({ x: 7, y: 7, w: 710, h: 886 })).toEqual({
			x: 14,
			y: 48,
			w: 696,
			h: 838,
		})
	})

	test('tab FLIP deltas match computeTabFlipDeltas thresholding', () => {
		const prev = { a: 10, b: 110, c: 210 }
		const next = { a: 10.4, b: 60, c: 260 }
		const out: Array<[string, number]> = []
		for (const id of ['a', 'b', 'c'] as const) {
			const res = sampleTabFlip(sheet, prev[id], next[id], 1)
			if (res.include) out.push([id, r4(res.delta)])
		}
		expect(out).toEqual(expected.motion.flip)
	})
})

describe('Horizon formula-derived geometry parity', () => {
	const geometry = createHorizonGeometrySheet()

	test('derived token ladder matches contract tokens', () => {
		expect(sampleDerivedTokens(geometry)).toEqual({
			paneInset: 7,
			paneRadius: 10,
			workspaceRadius: 16,
		})
	})

	test('content rect matches contentRectForPane for all 7 solved panes', () => {
		const options = { panePadding: 0, borderWidth: 1, tabBarHeight: 28, headerGap: 0 }
		const actual = expected.panes.map((pane: Rect) => sampleContentRect(geometry, pane, options))
		expect(actual.map(snapRect)).toEqual(expected.contentRects)
	})

	test('content rect matches default and optional insets', () => {
		expect(
			sampleContentRect(geometry, { x: 7, y: 7, w: 710, h: 886 })
		).toEqual({ x: 14, y: 48, w: 696, h: 838 })

		// A visible toolbar adds headerGap below the tab bar, matching core rectSolver.
		expect(
			sampleContentRect(
				geometry,
				{ x: 0, y: 0, w: 100, h: 100 },
				{ toolbarHeight: 12, contentInsetSide: 2, contentInsetBottom: 3 }
			)
		).toEqual({ x: 9, y: 59, w: 82, h: 31 })
	})
})
