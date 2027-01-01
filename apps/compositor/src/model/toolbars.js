// App-owned pane chrome descriptors for Horizon (ADR 0048, 2026-12-30 ruling).
// A view opts in by appearing in viewToolbars and/or viewSidebars; absent views
// get no strip, no toggles, and the full content well.
//
// viewSidebars shape:
//   viewId -> {
//     left?:  { label, icon, width, defaultOpen?, items?: [{ id, label, icon?, active? }] },
//     right?: { ...same }
//   }

export function activeTabIdForPane(pane) {
  if (!pane?.config) return null
  return pane.config.tabs?.[pane.config.activeTabIndex] ?? null
}

export function toolbarForPane(pane, viewToolbars) {
  const id = activeTabIdForPane(pane)
  if (!id || !viewToolbars) return null
  return viewToolbars[id] ?? null
}

export function sidebarSpecsForPane(pane, viewSidebars) {
  const viewId = activeTabIdForPane(pane)
  const spec = viewId && viewSidebars ? viewSidebars[viewId] : null
  return {
    viewId,
    left: spec?.left ?? null,
    right: spec?.right ?? null
  }
}

export function hasChromeForPane(pane, viewToolbars, viewSidebars) {
  if (toolbarForPane(pane, viewToolbars)) return true
  const sides = sidebarSpecsForPane(pane, viewSidebars)
  return Boolean(sides.left || sides.right)
}

export function toolbarHeightForPane(pane, viewToolbars, toolbarHeight, viewSidebars = null) {
  const h = Number(toolbarHeight)
  if (!Number.isFinite(h) || h <= 0) return 0
  return hasChromeForPane(pane, viewToolbars, viewSidebars) ? h : 0
}

/** Stable state key for a pane/view/sidebar open flag. */
export function sidebarOpenKey(paneId, viewId, side, prefix = '') {
  return `${prefix}${paneId}:${viewId}:${side}`
}

/**
 * Resolve left/right sidebar cards beside a content well with a gap between
 * each card and the content. `left` / `right` are descriptors only when open.
 * Widths are clamped so cards never consume the whole well. A descriptor's
 * optional `progress` (0..1) scales its width and gap together so presence
 * animates from zero without a jump; progress is omitted/1 when fully open.
 */
export function sidebarLayout(well, { left = null, right = null } = {}, gap = 6) {
  const g = Math.max(0, Number(gap) || 0)
  const maxW = Math.max(0, well.w * 0.45)
  const progressOf = (desc) => {
    if (!desc) return 0
    const raw = Number(desc.progress)
    return Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 1
  }
  const widthOf = (desc) => {
    const raw = Number(desc?.width)
    const w = Number.isFinite(raw) && raw > 0 ? raw : 180
    return Math.max(0, Math.min(w, maxW)) * progressOf(desc)
  }
  let leftW = left ? widthOf(left) : 0
  let rightW = right ? widthOf(right) : 0
  let leftGap = leftW > 0 ? g * progressOf(left) : 0
  let rightGap = rightW > 0 ? g * progressOf(right) : 0
  // Very narrow wells: keep the content positive by trimming right, then left.
  let overflow = leftW + rightW + leftGap + rightGap - well.w
  if (overflow > 0 && rightW > 0) {
    const cut = Math.min(rightW, overflow)
    rightW -= cut
    overflow -= cut
    if (rightW <= 0.5) {
      rightW = 0
      rightGap = 0
    }
  }
  if (overflow > 0 && leftW > 0) {
    const cut = Math.min(leftW, overflow)
    leftW -= cut
    if (leftW <= 0.5) {
      leftW = 0
      leftGap = 0
    }
  }
  const leftRect = leftW > 0 ? { x: well.x, y: well.y, w: leftW, h: well.h } : null
  const rightRect = rightW > 0 ? { x: well.x + well.w - rightW, y: well.y, w: rightW, h: well.h } : null
  const content = {
    x: well.x + leftW + leftGap,
    y: well.y,
    w: Math.max(0, well.w - leftW - leftGap - rightW - rightGap),
    h: well.h
  }
  return { leftRect, rightRect, content }
}
