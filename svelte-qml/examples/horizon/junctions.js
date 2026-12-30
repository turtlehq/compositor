// Omnidirectional resize junctions (3+ panes meeting at one point).
//
// The rect solver emits one resizer per split point, each locked to its axis.
// Where a left/right gutter crosses a top/bottom gutter and three or more panes
// touch that point, dragging the intersection should move both split points at
// once. Everything here is pure so both the outer stage and nested Group
// stages read the same geometry and ratio decisions.
import {
	applySplitRatio,
	equalizeSplitRatio,
	nudgeSplitRatio,
	pointerToSplitRatio
} from '../../src/vendor/horizon-core.js'

const MEET_TOLERANCE = 4 // half a gutter (gap/2) plus a hairline

/** Count panes whose perimeter touches (x, y) within the gutter tolerance. */
function panesMeetingAt(panes, x, y, tol) {
	let count = 0
	for (let i = 0; i < panes.length; i++) {
		const p = panes[i]
		if (x < p.x - tol || x > p.x + p.w + tol || y < p.y - tol || y > p.y + p.h + tol) continue
		const onSide = Math.abs(x - p.x) <= tol || Math.abs(x - (p.x + p.w)) <= tol
		const onTop = Math.abs(y - p.y) <= tol || Math.abs(y - (p.y + p.h)) <= tol
		if (onSide || onTop) count++
	}
	return count
}

/**
 * Overlaps of perpendicular resizer bands where at least three panes meet.
 * Returns [{ id, x, y, w, h, horizontal, vertical, paneCount }].
 */
export function computeResizeJunctions(resizers, panes, opts = {}) {
	const tol = opts.tolerance ?? MEET_TOLERANCE
	const out = []
	for (let i = 0; i < resizers.length; i++) {
		const h = resizers[i]
		if (h.direction !== 'horizontal') continue
		for (let j = 0; j < resizers.length; j++) {
			const v = resizers[j]
			if (v.direction !== 'vertical') continue
			const x = Math.max(h.x, v.x)
			const y = Math.max(h.y, v.y)
			const w = Math.min(h.x + h.w, v.x + v.w) - x
			const hh = Math.min(h.y + h.h, v.y + v.h) - y
			if (w <= 0 || hh <= 0) continue
			// The true meeting point is where the two gutter centerlines cross.
			const cx = h.x + h.w / 2
			const cy = v.y + v.h / 2
			const paneCount = panesMeetingAt(panes, cx, cy, tol)
			if (paneCount < 3) continue
			const size = Math.max(h.w, v.h)
			out.push({
				id: `jx:${h.id}:${v.id}`,
				x: cx - size / 2,
				y: cy - size / 2,
				w: size,
				h: size,
				horizontal: h,
				vertical: v,
				paneCount
			})
		}
	}
	return out
}

function applyBoth(j, hRatio, vRatio) {
	const a = applySplitRatio(j.horizontal.split, j.horizontal.index, hRatio, {
		min: j.horizontal.minRatio,
		max: j.horizontal.maxRatio
	})
	const b = applySplitRatio(j.vertical.split, j.vertical.index, vRatio, {
		min: j.vertical.minRatio,
		max: j.vertical.maxRatio
	})
	return a.changed || b.changed
}

/** Drag both split points from a stage-local pointer position. */
export function applyJunctionResize(j, px, py, gap) {
	return applyBoth(
		j,
		pointerToSplitRatio(j.horizontal, px, gap),
		pointerToSplitRatio(j.vertical, py, gap)
	)
}

/** Double-click: even out both splits. */
export function equalizeJunction(j) {
	return applyBoth(j, equalizeSplitRatio(j.horizontal), equalizeSplitRatio(j.vertical))
}

/** Keyboard: nudge one axis (or both with Shift). Returns true on any change. */
export function nudgeJunction(j, key, shift, step) {
	const left = key === 'ArrowLeft'
	const right = key === 'ArrowRight'
	const up = key === 'ArrowUp'
	const down = key === 'ArrowDown'
	if (!left && !right && !up && !down) return false
	let hd = 0
	let vd = 0
	if (left) hd = -step
	else if (right) hd = step
	else if (up) vd = -step
	else if (down) vd = step
	if (shift) {
		const both = hd !== 0 ? hd : vd
		hd = both
		vd = both
	}
	const hRatio = hd === 0
		? j.horizontal.split.splitPoints[j.horizontal.index]
		: nudgeSplitRatio(j.horizontal, hd)
	const vRatio = vd === 0
		? j.vertical.split.splitPoints[j.vertical.index]
		: nudgeSplitRatio(j.vertical, vd)
	return applyBoth(j, hRatio, vRatio)
}
