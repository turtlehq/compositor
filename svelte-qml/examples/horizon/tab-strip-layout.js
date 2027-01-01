export const TAB_COUNTER_PAD = 42

export function maskAlphaColor(a) {
  const h = Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0')
  return `#${h}ffffff`
}

export function measurePaneTabLayout(pane, viewportNodes, tabNodes, getRect, tabGap) {
  const vpNode = viewportNodes.get(pane.id)
  if (!vpNode) return null
  const vpRect = getRect(vpNode)
  const viewportW = vpRect.width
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
