export const TAB_COUNTER_PAD = 42
export const TAB_MAX_WIDTH = 168

/**
 * Deterministic width estimate for an expanded tab before its label reports
 * an intrinsic width (pure JS, QV4-safe).
 */
export function estimateTabExpandedWidth(title, tabBarHeight = 24, maxWidth = TAB_MAX_WIDTH, hasClose = true) {
  const len = Math.min(String(title || '').length, 16)
  // close-tab base: border(2)+pl(5)+icon(12)+gap(6)+gap(6)+close(16)+pr(8) = 55; workspace-tab base: 36
  const overhead = hasClose ? 56 : 38
  const est = overhead + len * 6.6
  return Math.min(maxWidth, Math.max(tabBarHeight + (hasClose ? 36 : 24), Math.round(est)))
}

/**
 * Pure 1D linear strip layout along `axis` ('x' | 'y'): computes exact target
 * (x, y, w, h) for every item, active pill rect, optional secondary peek pill,
 * total strip extent (`contentSpan`), and trailing `+` button coordinates.
 */
export function computeLinearStripLayout({
  items = [],
  axis = 'x',
  activeIndex = 0,
  peekIndex = -1,
  collapsedSize = 24,
  crossSize = 24,
  gap = 4,
  maxItemSize = TAB_MAX_WIDTH,
  isItemCollapsed = () => false,
  getExpandedSize = () => 92
} = {}) {
  const out = []
  let pos = 0
  let pill = null
  let peekPill = null
  const horiz = axis !== 'y'
  for (let i = 0; i < items.length; i++) {
    const id = items[i]
    const isActive = i === activeIndex
    const isCollapsed = Boolean(isItemCollapsed(id, i, isActive))
    const rawSize = isCollapsed ? collapsedSize : getExpandedSize(id, i, isActive)
    const size = isCollapsed
      ? collapsedSize
      : Math.min(maxItemSize, Math.max(collapsedSize, Math.round(rawSize * 10) / 10))
    const rect = horiz
      ? { x: pos, y: 0, w: size, h: crossSize }
      : { x: 0, y: pos, w: crossSize, h: size }
    out.push({ id, ...rect, isActive, isCollapsed })
    if (isActive) pill = { ...rect }
    if (i === peekIndex && peekIndex !== activeIndex) peekPill = { ...rect }
    pos += size + (i + 1 < items.length ? gap : 0)
  }
  const trailingPos = out.length > 0 ? pos + gap : 0
  return {
    items: out,
    contentW: pos,
    contentSpan: pos,
    trailingPos,
    pill,
    peekPill
  }
}

/**
 * Single mathematical source of truth for grouped tab strip layout (mirrors
 * grouped-tabs-css_aid.html's computeLayout).
 */
export function computeTabStripLayout({
  tabs = [],
  activeIndex = 0,
  collapseInactiveTabs = true,
  collapseAllTabs = false,
  collapseActiveTab = false,
  tabBarHeight = 24,
  tabGap = 4,
  maxTabWidth = TAB_MAX_WIDTH,
  resolveExpandedWidth = () => 92
} = {}) {
  return computeLinearStripLayout({
    items: tabs,
    axis: 'x',
    activeIndex,
    collapsedSize: tabBarHeight,
    crossSize: tabBarHeight,
    gap: tabGap,
    maxItemSize: maxTabWidth,
    isItemCollapsed: (_id, _i, isActive) =>
      collapseAllTabs || (collapseInactiveTabs && (!isActive || collapseActiveTab)),
    getExpandedSize: (id, _i, isActive) => resolveExpandedWidth(id, isActive)
  })
}

/**
 * Single mathematical source of truth for top-bar workspace tabs.
 */
export function computeWorkspaceStripLayout({
  items = [],
  activeIndex = 0,
  collapseInactiveTabs = true,
  buttonHeight = 24,
  collapsedWidth = 24,
  gap = 4,
  maxTabWidth = TAB_MAX_WIDTH,
  isItemExpanded = (_id, _i, isActive) => isActive || !collapseInactiveTabs,
  resolveExpandedWidth = () => 92
} = {}) {
  return computeLinearStripLayout({
    items,
    axis: 'x',
    activeIndex,
    collapsedSize: collapsedWidth,
    crossSize: buttonHeight,
    gap,
    maxItemSize: maxTabWidth,
    isItemCollapsed: (id, i, isActive) => !isItemExpanded(id, i, isActive),
    getExpandedSize: (id, i, isActive) => resolveExpandedWidth(id, i, isActive)
  })
}

/**
 * Single mathematical source of truth for the icon rail (vertical left/right or
 * horizontal bottom), producing item slots plus active + peek highlight rects.
 */
export function computeRailStripLayout({
  items = [],
  activeIndex = 0,
  peekIndex = -1,
  horizontal = false,
  itemSize = 32,
  gap = 4
} = {}) {
  return computeLinearStripLayout({
    items,
    axis: horizontal ? 'x' : 'y',
    activeIndex,
    peekIndex,
    collapsedSize: itemSize,
    crossSize: itemSize,
    gap,
    maxItemSize: itemSize,
    isItemCollapsed: () => true
  })
}

export function maskAlphaColor(a) {
  const h = Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0')
  return `#${h}ffffff`
}

export function measurePaneTabLayout(pane, viewportNodes, tabNodes, getRect, tabGap, maxViewportW = 0) {
  const vpNode = viewportNodes.get(pane.id)
  if (!vpNode) return null
  const vpRect = getRect(vpNode)
  const viewportW = maxViewportW > 0 ? maxViewportW : vpRect.width
  if (viewportW <= 0) return null
  const tabs = []
  let x = 0
  for (let i = 0; i < pane.config.tabs.length; i++) {
    const tid = pane.config.tabs[i]
    const tn = tabNodes.get(pane.id + ':' + tid)
    if (!tn) continue
    const w = getRect(tn).width
    if (w <= 0) continue
    tabs.push({ id: tid, left: x, right: x + w, w })
    x += w + tabGap
  }
  const contentW = tabs.length > 0 ? tabs[tabs.length - 1].right : 0
  return { viewportW, contentW, tabs, maxScroll: Math.max(0, contentW - viewportW) }
}

export function overflowCountsFor(tabs, viewportW, scrollX) {
  let left = 0
  let right = 0
  for (let i = 0; i < tabs.length; i++) {
    const t = tabs[i]
    if (t.left < scrollX - 1) left++
    if (t.right > scrollX + viewportW + 1) right++
  }
  return { left, right }
}

export function computeRevealScroll(pane, m, scrollX, counterPad = TAB_COUNTER_PAD) {
  const active = m.tabs[pane.config.activeTabIndex]
  if (!active) return scrollX
  const counts = overflowCountsFor(m.tabs, m.viewportW, scrollX)
  const padL = counts.left > 0 ? counterPad : 0
  const padR = counts.right > 0 ? counterPad : 0
  const viewLeft = scrollX + padL
  const viewRight = scrollX + m.viewportW - padR
  let next = scrollX
  if (active.left < viewLeft) next = active.left - padL
  else if (active.right > viewRight) next = active.right - m.viewportW + padR
  return Math.max(0, Math.min(m.maxScroll, next))
}

/** Active-tab pill rect in tab-viewport local coords (strip scroll applied). */
export function activeTabPillRect(pane, layoutEntry, tabBarHeight) {
  if (!layoutEntry?.tabs?.length || !(tabBarHeight > 0)) return null
  const active = layoutEntry.tabs[pane.config.activeTabIndex]
  if (!active) return null
  const scrollX = layoutEntry.scrollX ?? 0
  return {
    x: active.left - scrollX,
    y: 0,
    w: active.w,
    h: tabBarHeight
  }
}

export function nextStepScrollTarget(entry, dir, counterPad = TAB_COUNTER_PAD) {
  if (!entry) return null
  const padL = entry.leftCount > 0 ? counterPad : 0
  const padR = entry.rightCount > 0 ? counterPad : 0
  let target = entry.scrollX
  if (dir > 0) {
    const viewRight = entry.scrollX + entry.viewportW - padR
    for (let i = 0; i < entry.tabs.length; i++) {
      const t = entry.tabs[i]
      if (t.right > viewRight + 1) {
        target = entry.scrollX + (t.right - viewRight)
        break
      }
    }
  } else {
    const viewLeft = entry.scrollX + padL
    for (let i = entry.tabs.length - 1; i >= 0; i--) {
      const t = entry.tabs[i]
      if (t.left < viewLeft - 1) {
        target = entry.scrollX + (t.left - viewLeft)
        break
      }
    }
  }
  return target
}
