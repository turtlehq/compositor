// App-owned window toolbar descriptors for Horizon panes (ADR 0048, 2026-12-30 ruling).
// A view opts in by appearing in viewToolbars; absent views get no strip and the full well.

export function activeTabIdForPane(pane) {
  if (!pane?.config) return null
  return pane.config.tabs?.[pane.config.activeTabIndex] ?? null
}

export function toolbarForPane(pane, viewToolbars) {
  const id = activeTabIdForPane(pane)
  if (!id || !viewToolbars) return null
  return viewToolbars[id] ?? null
}

export function toolbarHeightForPane(pane, viewToolbars, toolbarHeight) {
  const h = Number(toolbarHeight)
  if (!Number.isFinite(h) || h <= 0) return 0
  return toolbarForPane(pane, viewToolbars) ? h : 0
}
