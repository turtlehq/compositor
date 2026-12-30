// Pure geometry for the floating pane/group drag chassis.
// The chassis lifts out of the source pane rect, follows the pointer with the
// original grab point anchored, and morphs into the drop preview when hovering
// an edge/center target (same idea as the pin grid↔dialog chassis).
import { easePinMorph } from './pin-morph.js'

export const DRAG_MORPH_DURATION_MS = 220

/** Rect that follows the pointer while keeping the grabbed pane point under it. */
export function dragFollowRect(sourceRect, grabPaneX, grabPaneY, point) {
  const w = Math.max(0, sourceRect?.w ?? 0)
  const h = Math.max(0, sourceRect?.h ?? 0)
  return {
    x: point.x - grabPaneX,
    y: point.y - grabPaneY,
    w,
    h,
  }
}

/**
 * Target rect for the chassis:
 * - edge/center hover: morph to the drop preview rect (`hover.ghostRect`)
 * - tabbar hover: keep the whole pane under the pointer; the tab marker shows the slot
 * - no hover: follow the pointer at source pane size
 */
export function dragChassisTargetRect(sourceRect, grabPaneX, grabPaneY, point, hover) {
  const follow = dragFollowRect(sourceRect, grabPaneX, grabPaneY, point)
  if (!hover || !hover.ghostRect) return follow
  if (hover.kind === 'edge' || hover.kind === 'center') {
    const r = hover.ghostRect
    return { x: r.x, y: r.y, w: r.w, h: r.h }
  }
  return follow
}

/** Final pane rect after the drop commits, accounting for the split gap. */
export function dragLandingRect(hover, gap = 0) {
  if (!hover || !hover.ghostRect) return null
  const r = hover.ghostRect
  if (hover.kind === 'center') return { x: r.x, y: r.y, w: r.w, h: r.h }
  if (hover.kind === 'tabbar') {
    const p = hover.pane
    return p ? { x: p.x, y: p.y, w: p.w, h: p.h } : { x: r.x, y: r.y, w: r.w, h: r.h }
  }
  if (hover.kind === 'edge') {
    const half = Math.max(0, gap / 2)
    if (hover.side === 'left') return { x: r.x, y: r.y, w: Math.max(0, r.w - half), h: r.h }
    if (hover.side === 'right') return { x: r.x + half, y: r.y, w: Math.max(0, r.w - half), h: r.h }
    if (hover.side === 'top') return { x: r.x, y: r.y, w: r.w, h: Math.max(0, r.h - half) }
    return { x: r.x, y: r.y + half, w: r.w, h: Math.max(0, r.h - half) }
  }
  return { x: r.x, y: r.y, w: r.w, h: r.h }
}

/** Sample a landing/cancel morph: ease-out rect motion with a late fade. */
export function sampleDragSettle(fromRect, toRect, t) {
  const p = easePinMorph(t)
  const fade = t <= 0.45 ? 1 : Math.max(0, 1 - easePinMorph((t - 0.45) / 0.55))
  return {
    rect: {
      x: fromRect.x + (toRect.x - fromRect.x) * p,
      y: fromRect.y + (toRect.y - fromRect.y) * p,
      w: fromRect.w + (toRect.w - fromRect.w) * p,
      h: fromRect.h + (toRect.h - fromRect.h) * p,
    },
    opacity: fade,
    progress: p,
  }
}
