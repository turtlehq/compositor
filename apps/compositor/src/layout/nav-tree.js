import { computeLayoutRects } from '@turtle.tech/compositor'
import { HORIZON_METRICS } from '../theme/palette.js'

export const NAV_INDENT = 16

export function navMatches(node, q) {
  return (
    String(node.label ?? '').toLowerCase().indexOf(q) !== -1 ||
    String(node.viewId ?? node.id ?? '').toLowerCase().indexOf(q) !== -1
  )
}

export function navSectionBg(node) {
  if (!node.sectionActive) return ''
  return `bg-[var(--hl-fg)]/5 ${node.sectionStart ? 'rounded-t' : ''} ${node.sectionEnd ? 'rounded-b' : ''}`
}

export function buildNavTree(config, groupLayouts, viewTitles, viewIcons, opts = {}) {
  if (!config?.root) return []
  const hideTabBar = Boolean(opts.hideTabBar)
  // Pane numbers are unique across the whole tree. Nested group configs each
  // start from their own first pane, so a local idx would duplicate outer labels.
  let paneSeq = 0
  const walkConfig = (cfg, prefix, depth) => {
    if (!cfg?.root) return []
    const solvedNav = computeLayoutRects(
      cfg.root,
      depth === 0 ? { width: 1024, height: 620 } : { width: 800, height: 500 },
      HORIZON_METRICS
    )
    return solvedNav.paneList.map((p) => {
      const paneKey = `${prefix}-${p.id}`
      const grouped = p.config.grouped !== false
      const paneNumber = ++paneSeq
      return {
        kind: 'pane',
        id: paneKey,
        label: `Pane ${paneNumber}`,
        depth,
        tabs: p.config.tabs.length,
        grouped,
        tabBarSuppressed: grouped && hideTabBar,
        ungrouped: !grouped,
        children: p.config.tabs.map((vid) => {
          const isGroup = Boolean(groupLayouts[vid])
          return {
            kind: isGroup ? 'group' : 'view',
            id: `${paneKey}-${vid}`,
            viewId: vid,
            label: viewTitles[vid] ?? vid,
            icon: isGroup ? 'layers' : viewIcons[vid] ?? 'file',
            color: isGroup ? 'var(--hl-tone-success)' : 'var(--hl-accent)',
            depth: depth + 1,
            grouped: true,
            tabBarSuppressed: hideTabBar,
            ungrouped: false,
            children: isGroup ? walkConfig(groupLayouts[vid], `${paneKey}-${vid}`, depth + 2) : []
          }
        })
      }
    })
  }
  return walkConfig(config, 'root', 0)
}

export function collectPinnedViewIds(pinConfig) {
  if (!pinConfig?.root) return []
  const solvedPin = computeLayoutRects(pinConfig.root, { width: 420, height: 320 }, HORIZON_METRICS)
  const out = []
  for (let i = 0; i < solvedPin.paneList.length; i++) {
    const tabs = solvedPin.paneList[i].config.tabs
    for (let t = 0; t < tabs.length; t++) if (out.indexOf(tabs[t]) === -1) out.push(tabs[t])
  }
  return out
}

export function flattenNavRows(navTree, { search = '', collapsed = new Set(), selectedId = null } = {}) {
  const q = String(search ?? '').trim().toLowerCase()
  const filter = (nodes) => {
    if (!q) return nodes
    const out = []
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const self = navMatches(node, q)
      const kids = node.children?.length ? filter(node.children) : []
      if (self || kids.length) {
        out.push({ ...node, children: self && node.kind !== 'view' ? node.children : kids })
      }
    }
    return out
  }
  const rows = []
  const sections = []
  const walk = (nodes, section) => {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const hasChildren = Boolean(node.children?.length)
      const isCollapsed = collapsed.has(node.id) && !q
      let sec = section
      let isStart = false
      if (node.kind === 'pane' && node.depth === 0) {
        sec = { id: node.id, active: false, rows: [] }
        sections.push(sec)
        isStart = true
      }
      const row = {
        ...node,
        hasChildren,
        collapsed: isCollapsed,
        sectionId: sec?.id ?? null,
        sectionStart: isStart,
        sectionEnd: false,
        sectionActive: false
      }
      rows.push(row)
      if (sec) sec.rows.push(row)
      if (sec && node.viewId && node.viewId === selectedId) sec.active = true
      if (hasChildren && !isCollapsed) walk(node.children, sec)
    }
  }
  walk(filter(navTree), null)
  for (const sec of sections) {
    if (sec.rows.length) sec.rows[sec.rows.length - 1].sectionEnd = true
    for (const row of sec.rows) row.sectionActive = sec.active
  }
  return rows
}

export function filterPinnedNavRows(pinnedViewIds, viewTitles, viewIcons, search = '') {
  const q = String(search ?? '').trim().toLowerCase()
  const rows = []
  for (let i = 0; i < pinnedViewIds.length; i++) {
    const vid = pinnedViewIds[i]
    const row = { viewId: vid, label: viewTitles[vid] ?? vid, icon: viewIcons[vid] ?? 'file' }
    if (!q || navMatches(row, q)) rows.push(row)
  }
  return rows
}
