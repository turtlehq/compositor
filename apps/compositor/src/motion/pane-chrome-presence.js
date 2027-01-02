import { isPaneGrouped } from '@turtle.tech/compositor'
import { contentRectForPane } from '@turtle/formula-motion'
import { curveByName } from './group-motion.js'
import { HORIZON_METRICS } from '../theme/palette.js'
import {
  activeTabIdForPane,
  hasChromeForPane,
  sidebarLayout,
  sidebarOpenKey,
  sidebarSpecsForPane,
  toolbarHeightForPane
} from '../model/toolbars.js'

const clamp01 = (v) => Math.max(0, Math.min(1, v))

export function chromeRowForPane(pane, viewToolbars, viewSidebars) {
  const id = activeTabIdForPane(pane)
  const sideSpec = sidebarSpecsForPane(pane, viewSidebars)
  return {
    viewId: id,
    toolbar: id && viewToolbars ? (viewToolbars[id] ?? null) : null,
    leftSidebar: sideSpec.left,
    rightSidebar: sideSpec.right
  }
}

export function animatedToolbarHeight(pane, toolbarPresence, viewToolbars, toolbarHeight, viewSidebars) {
  const entry = toolbarPresence.get(pane.id)
  if (entry) return Math.max(0, entry.toolbarHeight * clamp01(entry.progress))
  return toolbarHeightForPane(pane, viewToolbars, toolbarHeight, viewSidebars)
}

export function animatedTabbarMetrics(pane, tabbarPresence, tabBarHeight) {
  const entry = tabbarPresence.get(pane.id)
  if (entry) {
    const progress = clamp01(entry.progress)
    return { height: Math.max(0, entry.baseHeight * progress), progress }
  }
  const active = Number(tabBarHeight) > 0 && isPaneGrouped(pane?.config)
  return { height: active ? Number(tabBarHeight) : 0, progress: active ? 1 : 0 }
}

export function animatedTabbarHeight(pane, tabbarPresence, tabBarHeight) {
  return animatedTabbarMetrics(pane, tabbarPresence, tabBarHeight).height
}

export function paneChromeMetrics(pane, metrics) {
  if (isPaneGrouped(pane?.config)) return metrics
  return { ...metrics, panePadding: 0, borderWidth: 0, headerGap: 0, gap: 0 }
}

export function contentOptsForPane(
  pane,
  metrics,
  toolbarPresence,
  tabbarPresence,
  viewToolbars,
  toolbarHeight,
  viewSidebars,
  tabBarHeight
) {
  const m = paneChromeMetrics(pane, metrics)
  return {
    panePadding: m.panePadding,
    borderWidth: m.borderWidth,
    tabBarHeight: animatedTabbarHeight(pane, tabbarPresence, tabBarHeight),
    headerGap: m.headerGap,
    toolbarHeight: animatedToolbarHeight(pane, toolbarPresence, viewToolbars, toolbarHeight, viewSidebars),
    toolbarSide: 'top'
  }
}

export function isPaneSidebarOpen(pane, side, openMap, keyPrefix, viewToolbars, viewSidebars) {
  const row = chromeRowForPane(pane, viewToolbars, viewSidebars)
  const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
  if (!row.viewId || !desc) return false
  const key = sidebarOpenKey(pane.id, row.viewId, side, keyPrefix)
  return openMap.has(key) ? Boolean(openMap.get(key)) : Boolean(desc.defaultOpen)
}

export function togglePaneSidebarMap(pane, side, openMap, keyPrefix, viewToolbars, viewSidebars) {
  const row = chromeRowForPane(pane, viewToolbars, viewSidebars)
  const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
  if (!row.viewId || !desc) return null
  const key = sidebarOpenKey(pane.id, row.viewId, side, keyPrefix)
  const current = openMap.has(key) ? Boolean(openMap.get(key)) : Boolean(desc.defaultOpen)
  const next = !current
  const nextMap = new Map(openMap)
  nextMap.set(key, next)
  return { nextMap, viewId: row.viewId, next }
}

export function animatedSidebarDescriptor(pane, side, sidebarPresence, openMap, keyPrefix, viewToolbars, viewSidebars) {
  const entry = sidebarPresence.get(`${pane.id}:${side}`)
  if (entry) {
    if (entry.progress <= 0.001) return null
    return { ...entry.descriptor, progress: entry.progress }
  }
  const row = chromeRowForPane(pane, viewToolbars, viewSidebars)
  const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
  if (!desc) return null
  return isPaneSidebarOpen(pane, side, openMap, keyPrefix, viewToolbars, viewSidebars)
    ? { ...desc, progress: 1 }
    : null
}

export function openSidebarSpecsForPane(pane, sidebarPresence, openMap, keyPrefix, viewToolbars, viewSidebars) {
  return {
    left: animatedSidebarDescriptor(pane, 'left', sidebarPresence, openMap, keyPrefix, viewToolbars, viewSidebars),
    right: animatedSidebarDescriptor(pane, 'right', sidebarPresence, openMap, keyPrefix, viewToolbars, viewSidebars)
  }
}

export function sidebarRectsForPane(
  pane,
  metrics,
  toolbarPresence,
  tabbarPresence,
  sidebarPresence,
  openMap,
  keyPrefix,
  viewToolbars,
  toolbarHeight,
  viewSidebars,
  tabBarHeight
) {
  const m = paneChromeMetrics(pane, metrics)
  const base = contentRectForPane(
    pane,
    contentOptsForPane(pane, m, toolbarPresence, tabbarPresence, viewToolbars, toolbarHeight, viewSidebars, tabBarHeight)
  )
  const specs = openSidebarSpecsForPane(pane, sidebarPresence, openMap, keyPrefix, viewToolbars, viewSidebars)
  const layout = sidebarLayout(base, specs, m.gap)
  return { ...layout, left: specs.left, right: specs.right }
}

export function nextToolbarPresence(
  panes,
  prevMap,
  initialized,
  { now, durationMs, curveName, snap, toolbarHeight, viewToolbars, viewSidebars }
) {
  const next = new Map()
  let animating = false
  for (let i = 0; i < panes.length; i++) {
    const pane = panes[i]
    const row = chromeRowForPane(pane, viewToolbars, viewSidebars)
    const present = Number(toolbarHeight) > 0 && hasChromeForPane(pane, viewToolbars, viewSidebars)
    const baseHeight = Number(toolbarHeight) > 0 ? Number(toolbarHeight) : HORIZON_METRICS.toolbarHeight
    const prev = prevMap.get(pane.id)
    if (!initialized || !prev) {
      if (present) {
        next.set(pane.id, {
          progress: 1,
          from: 1,
          to: 1,
          startedAt: now,
          durationMs: 0,
          curveName,
          toolbar: row.toolbar,
          leftSidebar: row.leftSidebar,
          rightSidebar: row.rightSidebar,
          toolbarHeight: baseHeight
        })
      }
      continue
    }
    if (present) {
      if (prev.to === 1) {
        next.set(pane.id, {
          ...prev,
          toolbar: row.toolbar,
          leftSidebar: row.leftSidebar,
          rightSidebar: row.rightSidebar,
          toolbarHeight: baseHeight
        })
      } else if (snap) {
        next.set(pane.id, {
          ...prev,
          progress: 1,
          from: 1,
          to: 1,
          startedAt: now,
          durationMs: 0,
          toolbar: row.toolbar,
          leftSidebar: row.leftSidebar,
          rightSidebar: row.rightSidebar,
          toolbarHeight: baseHeight
        })
      } else {
        animating = true
        next.set(pane.id, {
          ...prev,
          from: clamp01(prev.progress),
          to: 1,
          startedAt: now,
          durationMs,
          curveName,
          toolbar: row.toolbar,
          leftSidebar: row.leftSidebar,
          rightSidebar: row.rightSidebar,
          toolbarHeight: baseHeight
        })
      }
    } else if (prev.to === 0) {
      if (snap) continue
      next.set(pane.id, prev)
      if (prev.progress > 0) animating = true
    } else if (prev.progress > 0 && !snap) {
      animating = true
      next.set(pane.id, {
        ...prev,
        from: clamp01(prev.progress),
        to: 0,
        startedAt: now,
        durationMs,
        curveName
      })
    }
  }
  return { next, animating }
}

export function stepToolbarPresenceMap(prevMap, now) {
  const next = new Map()
  let animating = false
  prevMap.forEach((entry, paneId) => {
    if (entry.from === entry.to || entry.durationMs <= 0) {
      if (entry.to === 0) {
        if (entry.durationMs > 0) next.set(paneId, { ...entry, progress: 0, from: 0 })
        return
      }
      next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
      return
    }
    const raw = clamp01((now - entry.startedAt) / entry.durationMs)
    if (raw >= 1) {
      if (entry.to === 0) {
        next.set(paneId, { ...entry, progress: 0, from: 0 })
        return
      }
      next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
      return
    }
    const eased = curveByName(entry.curveName)(raw)
    const progress = entry.from + (entry.to - entry.from) * eased
    animating = true
    next.set(paneId, { ...entry, progress })
  })
  return { next, animating }
}

export function nextTabbarPresence(
  panes,
  prevMap,
  initialized,
  { now, durationMs, curveName, snap, tabBarHeight }
) {
  const next = new Map()
  let animating = false
  const activeHeight = Number(tabBarHeight) > 0 ? Number(tabBarHeight) : 0
  for (let i = 0; i < panes.length; i++) {
    const pane = panes[i]
    const present = activeHeight > 0 && isPaneGrouped(pane.config)
    const prev = prevMap.get(pane.id)
    const baseHeight = present ? activeHeight : prev?.baseHeight ?? (activeHeight || HORIZON_METRICS.tabBarHeight)
    if (!initialized || !prev) {
      if (present) {
        next.set(pane.id, { progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, baseHeight })
      } else if (!snap) {
        // Keep a zero-progress entry so a later show can animate open.
        next.set(pane.id, { progress: 0, from: 0, to: 0, startedAt: now, durationMs: 0, curveName, baseHeight })
      }
      continue
    }
    if (present) {
      if (prev.to === 1) {
        next.set(pane.id, { ...prev, baseHeight })
      } else if (snap) {
        next.set(pane.id, { ...prev, progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, baseHeight })
      } else {
        animating = true
        next.set(pane.id, {
          ...prev,
          from: clamp01(prev.progress),
          to: 1,
          startedAt: now,
          durationMs,
          curveName,
          baseHeight
        })
      }
    } else if (prev.to === 0) {
      if (snap) continue
      next.set(pane.id, { ...prev, baseHeight })
      if (prev.progress > 0) animating = true
    } else if (snap) {
      // Snap-hide: drop the presence entry and unmount the bar immediately.
    } else if (prev.progress > 0) {
      animating = true
      next.set(pane.id, {
        ...prev,
        from: clamp01(prev.progress),
        to: 0,
        startedAt: now,
        durationMs,
        curveName,
        baseHeight
      })
    } else {
      next.set(pane.id, { ...prev, baseHeight })
    }
  }
  return { next, animating }
}

export function stepTabbarPresenceMap(prevMap, now) {
  const next = new Map()
  let animating = false
  prevMap.forEach((entry, paneId) => {
    if (entry.from === entry.to || entry.durationMs <= 0) {
      next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
      return
    }
    const raw = clamp01((now - entry.startedAt) / entry.durationMs)
    if (raw >= 1) {
      next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
      return
    }
    const eased = curveByName(entry.curveName)(raw)
    next.set(paneId, { ...entry, progress: entry.from + (entry.to - entry.from) * eased })
    animating = true
  })
  return { next, animating }
}

export function nextSidebarPresence(
  panes,
  prevMap,
  initialized,
  { now, durationMs, curveName, snap, openMap, keyPrefix, viewToolbars, viewSidebars }
) {
  const next = new Map()
  let animating = false
  const sides = ['left', 'right']
  for (let i = 0; i < panes.length; i++) {
    const pane = panes[i]
    const row = chromeRowForPane(pane, viewToolbars, viewSidebars)
    for (let s = 0; s < 2; s++) {
      const side = sides[s]
      const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
      const open = Boolean(row.viewId && desc && isPaneSidebarOpen(pane, side, openMap, keyPrefix, viewToolbars, viewSidebars))
      const key = `${pane.id}:${side}`
      const prev = prevMap.get(key)
      if (!initialized) {
        if (open) next.set(key, { progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, descriptor: desc })
        continue
      }
      if (open) {
        if (!prev) {
          if (snap) {
            next.set(key, { progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, descriptor: desc })
          } else {
            animating = true
            next.set(key, { progress: 0, from: 0, to: 1, startedAt: now, durationMs, curveName, descriptor: desc })
          }
        } else if (prev.to === 1) {
          next.set(key, { ...prev, descriptor: desc })
          if (prev.progress < 1 && prev.from !== prev.to) animating = true
        } else if (snap) {
          next.set(key, { ...prev, progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, descriptor: desc })
        } else {
          animating = true
          next.set(key, {
            ...prev,
            from: clamp01(prev.progress),
            to: 1,
            startedAt: now,
            durationMs,
            curveName,
            descriptor: desc
          })
        }
      } else if (prev) {
        if (prev.to === 0) {
          if (!snap) {
            next.set(key, prev)
            if (prev.progress > 0 && prev.from !== prev.to) animating = true
          }
        } else if (snap) {
          // Drop the card immediately.
        } else if (prev.progress > 0) {
          animating = true
          next.set(key, {
            ...prev,
            from: clamp01(prev.progress),
            to: 0,
            startedAt: now,
            durationMs,
            curveName
          })
        }
      }
    }
  }
  const changed = next.size !== 0 || prevMap.size !== 0
  return { next, animating, changed }
}

export function stepSidebarPresenceMap(prevMap, now) {
  const next = new Map()
  let animating = false
  prevMap.forEach((entry, key) => {
    if (entry.from === entry.to || entry.durationMs <= 0) {
      if (entry.to === 0) return
      next.set(key, { ...entry, progress: entry.to, from: entry.to })
      return
    }
    const raw = clamp01((now - entry.startedAt) / entry.durationMs)
    if (raw >= 1) {
      if (entry.to === 0) return
      next.set(key, { ...entry, progress: entry.to, from: entry.to })
      return
    }
    const eased = curveByName(entry.curveName)(raw)
    const progress = entry.from + (entry.to - entry.from) * eased
    animating = true
    next.set(key, { ...entry, progress })
  })
  return { next, animating }
}
