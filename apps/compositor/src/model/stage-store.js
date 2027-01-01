// Swappable StageSnapshot persistence adapter (ADR-0002 / ADR-0013).
// Local storage is the default (localStorage on Web, QtCore.Settings on Qt);
// a future TurtleOS Hub / TrellisDB graph client implements the same
// { load, save, clear, subscribe } interface.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { getStorage } from '#platform'
import { normalizeRailLenses } from './lenses.js'

export const STAGE_SNAPSHOT_KEY = 'horizon-stage-snapshot:v1'
export const STAGE_SNAPSHOT_VERSION = 1

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
const optObj = (v) => (isObj(v) ? v : null)
const optArrLen = (v, len) => (Array.isArray(v) && v.length === len ? v : null)

export function serializeStageSnapshot(s) {
  return JSON.parse(
    JSON.stringify({
      version: STAGE_SNAPSHOT_VERSION,
      activeDesk: Number.isInteger(s.activeDesk) ? s.activeDesk : 0,
      desks: s.desks,
      deskNames: s.deskNames,
      deskIcons: s.deskIcons,
      groupLayouts: s.groupLayouts,
      pinConfig: s.pinConfig,
      viewTitles: s.viewTitles,
      viewIcons: s.viewIcons,
      viewFavicons: s.viewFavicons,
      viewUris: s.viewUris ?? {},
      railLenses: s.railLenses,
      activeLens: s.activeLens,
      sidebarLens: s.sidebarLens ?? s.activeLens,
      material: s.material,
      rim: s.rim,
      motionTier: s.motionTier,
      collapseInactiveTabs: Boolean(s.collapseInactiveTabs),
      collapseAllTabs: Boolean(s.collapseAllTabs)
    })
  )
}

function dedupeLayoutNode(node, seen) {
  if (!isObj(node)) return node
  if (Array.isArray(node.tabs)) {
    const activeId =
      Number.isInteger(node.activeTabIndex) && node.activeTabIndex >= 0 && node.activeTabIndex < node.tabs.length
        ? node.tabs[node.activeTabIndex]
        : null
    const nextTabs = []
    for (let i = 0; i < node.tabs.length; i++) {
      const id = node.tabs[i]
      if (typeof id === 'string') {
        if (seen[id]) continue
        seen[id] = true
      }
      nextTabs.push(id)
    }
    let nextActive = 0
    if (nextTabs.length > 0) {
      const found = activeId !== null ? nextTabs.indexOf(activeId) : -1
      if (found !== -1) nextActive = found
      else {
        const rawIdx = Number.isInteger(node.activeTabIndex) ? node.activeTabIndex : 0
        nextActive = Math.max(0, Math.min(rawIdx, nextTabs.length - 1))
      }
    }
    return { ...node, tabs: nextTabs, activeTabIndex: nextActive }
  }
  if (Array.isArray(node.views)) {
    const nextViews = []
    for (let i = 0; i < node.views.length; i++) {
      nextViews.push(dedupeLayoutNode(node.views[i], seen))
    }
    return { ...node, views: nextViews }
  }
  return { ...node }
}

function dedupeConfig(cfg) {
  if (!isObj(cfg) || !cfg.root) return cfg
  return { ...cfg, root: dedupeLayoutNode(cfg.root, Object.create(null)) }
}

function collectMaxSeq(val, state) {
  if (typeof val === 'string') {
    const m = /(?:^|-)(\d+)$/.exec(val)
    if (m) {
      const n = Number(m[1])
      if (Number.isFinite(n) && n > state.max) state.max = n
    }
    return
  }
  if (!val || typeof val !== 'object') return
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) collectMaxSeq(val[i], state)
    return
  }
  if (typeof val.id === 'string') collectMaxSeq(val.id, state)
  if (Array.isArray(val.tabs)) {
    for (let i = 0; i < val.tabs.length; i++) collectMaxSeq(val.tabs[i], state)
  }
  if (Array.isArray(val.views)) {
    for (let i = 0; i < val.views.length; i++) collectMaxSeq(val.views[i], state)
  }
  if (val.root) collectMaxSeq(val.root, state)
}

export function nextSeqFromSnapshot(snap, minSeq = 100) {
  const base = Number.isFinite(minSeq) ? Math.floor(minSeq) : 100
  if (!isObj(snap)) return base
  const state = { max: base }
  if (Array.isArray(snap.desks)) {
    for (let i = 0; i < snap.desks.length; i++) collectMaxSeq(snap.desks[i], state)
  }
  if (isObj(snap.groupLayouts)) {
    const gKeys = Object.keys(snap.groupLayouts)
    for (let i = 0; i < gKeys.length; i++) {
      collectMaxSeq(gKeys[i], state)
      collectMaxSeq(snap.groupLayouts[gKeys[i]], state)
    }
  }
  if (snap.pinConfig) collectMaxSeq(snap.pinConfig, state)
  for (const bag of [snap.viewTitles, snap.viewIcons, snap.viewFavicons, snap.viewUris]) {
    if (!isObj(bag)) continue
    const keys = Object.keys(bag)
    for (let i = 0; i < keys.length; i++) collectMaxSeq(keys[i], state)
  }
  return state.max
}

export function deserializeStageSnapshot(raw) {
  if (!isObj(raw) || !Array.isArray(raw.desks)) return null
  const desks = raw.desks.filter(isObj).map(dedupeConfig)
  if (!desks.length) return null
  const activeDesk = Number.isInteger(raw.activeDesk) && raw.activeDesk >= 0 && raw.activeDesk < desks.length ? raw.activeDesk : 0
  const railLenses = normalizeRailLenses(raw.railLenses)
  const activeLens = typeof raw.activeLens === 'string' && railLenses.some((l) => l.id === raw.activeLens) ? raw.activeLens : 'workbench'
  const sidebarLens = typeof raw.sidebarLens === 'string' && railLenses.some((l) => l.id === raw.sidebarLens) ? raw.sidebarLens : activeLens
  const rawGroups = optObj(raw.groupLayouts) ?? {}
  const groupLayouts = {}
  const gKeys = Object.keys(rawGroups)
  for (let i = 0; i < gKeys.length; i++) {
    groupLayouts[gKeys[i]] = dedupeConfig(rawGroups[gKeys[i]])
  }
  const pinConfig = dedupeConfig(optObj(raw.pinConfig) ?? { root: null })
  return {
    version: STAGE_SNAPSHOT_VERSION,
    activeDesk,
    desks,
    deskNames: optArrLen(raw.deskNames, desks.length),
    deskIcons: optArrLen(raw.deskIcons, desks.length),
    groupLayouts,
    pinConfig,
    viewTitles: optObj(raw.viewTitles),
    viewIcons: optObj(raw.viewIcons),
    viewFavicons: optObj(raw.viewFavicons),
    viewUris: optObj(raw.viewUris) ?? {},
    railLenses,
    activeLens,
    sidebarLens,
    material: raw.material === 'solid' || raw.material === 'glass' ? raw.material : 'glass',
    rim: raw.rim === 'lit' || raw.rim === 'hairline' ? raw.rim : 'hairline',
    motionTier: raw.motionTier === 'full' || raw.motionTier === 'reduced' || raw.motionTier === 'none' ? raw.motionTier : 'full',
    collapseInactiveTabs: raw.collapseInactiveTabs !== undefined ? Boolean(raw.collapseInactiveTabs) : true,
    collapseAllTabs: Boolean(raw.collapseAllTabs)
  }
}

function validateLayoutNode(node, path, errors) {
  if (!isObj(node)) {
    errors.push({ path, message: 'layout node must be an object' })
    return
  }
  if (Array.isArray(node.tabs)) {
    for (let i = 0; i < node.tabs.length; i++) {
      if (typeof node.tabs[i] !== 'string' || node.tabs[i].length === 0) {
        errors.push({ path: `${path}.tabs[${i}]`, message: 'tab view id must be a non-empty string' })
      }
    }
    if (node.tabs.length > 0) {
      if (
        !Number.isInteger(node.activeTabIndex) ||
        node.activeTabIndex < 0 ||
        node.activeTabIndex >= node.tabs.length
      ) {
        errors.push({
          path: `${path}.activeTabIndex`,
          message: `activeTabIndex must be an integer between 0 and ${node.tabs.length - 1}`
        })
      }
    } else if (node.activeTabIndex !== undefined && node.activeTabIndex !== 0) {
      errors.push({
        path: `${path}.activeTabIndex`,
        message: 'activeTabIndex must be 0 for an empty pane'
      })
    }
    return
  }
  if (node.direction === 'horizontal' || node.direction === 'vertical') {
    if (!Array.isArray(node.views) || node.views.length === 0) {
      errors.push({ path: `${path}.views`, message: 'split node views must be a non-empty array' })
      return
    }
    if (!Array.isArray(node.splitPoints)) {
      errors.push({ path: `${path}.splitPoints`, message: 'split node splitPoints must be an array' })
    } else {
      for (let i = 0; i < node.splitPoints.length; i++) {
        const sp = node.splitPoints[i]
        if (typeof sp !== 'number' || !Number.isFinite(sp)) {
          errors.push({ path: `${path}.splitPoints[${i}]`, message: 'splitPoint must be a finite number' })
        }
      }
    }
    for (let i = 0; i < node.views.length; i++) {
      validateLayoutNode(node.views[i], `${path}.views[${i}]`, errors)
    }
    return
  }
  errors.push({
    path,
    message: 'layout node must be a pane ({ tabs, activeTabIndex }) or split ({ direction, views, splitPoints })'
  })
}

function checkDuplicateTabs(node, seen, deskIndex, path, errors) {
  if (!isObj(node)) return
  if (Array.isArray(node.tabs)) {
    for (let i = 0; i < node.tabs.length; i++) {
      const id = node.tabs[i]
      if (typeof id !== 'string' || id.length === 0) continue
      if (seen[id]) {
        errors.push({
          path: `${path}.tabs[${i}]`,
          message: `Duplicate view id "${id}" in desk ${deskIndex}`
        })
      } else {
        seen[id] = true
      }
    }
    return
  }
  if (Array.isArray(node.views)) {
    for (let i = 0; i < node.views.length; i++) {
      checkDuplicateTabs(node.views[i], seen, deskIndex, `${path}.views[${i}]`, errors)
    }
  }
}

export function validateStageSnapshot(raw, opts = {}) {
  if (!isObj(raw) || !Array.isArray(raw.desks) || raw.desks.filter(isObj).length === 0) {
    const message = 'Invalid stage snapshot: desks must be a non-empty array of layout configs'
    return { ok: false, error: message, errors: [{ path: 'desks', message }] }
  }
  const errors = []
  const rawDesks = raw.desks.filter(isObj)
  for (let i = 0; i < rawDesks.length; i++) {
    const desk = rawDesks[i]
    if (!('root' in desk)) {
      errors.push({ path: `desks[${i}].root`, message: 'desk must have a root property' })
      continue
    }
    if (desk.root === null) continue
    checkDuplicateTabs(desk.root, Object.create(null), i, `desks[${i}].root`, errors)
    validateLayoutNode(desk.root, `desks[${i}].root`, errors)
  }
  if (errors.length > 0) {
    return { ok: false, error: errors[0].message, errors }
  }
  const snapshot = deserializeStageSnapshot(raw)
  if (!snapshot) {
    const message = 'Invalid stage snapshot: desks must be a non-empty array of layout configs'
    return { ok: false, error: message, errors: [{ path: 'desks', message }] }
  }
  if (typeof opts.computeLayoutRects === 'function') {
    for (let i = 0; i < snapshot.desks.length; i++) {
      const root = snapshot.desks[i].root
      if (root === null) continue
      try {
        const solved = opts.computeLayoutRects(root, { width: 1024, height: 620 }, opts.metrics)
        if (!solved || !Array.isArray(solved.paneList) || solved.paneList.length === 0) {
          errors.push({
            path: `desks[${i}].root`,
            message: `desk ${i} layout solved to zero panes`
          })
        }
      } catch (err) {
        errors.push({
          path: `desks[${i}].root`,
          message: err instanceof Error ? err.message : String(err)
        })
      }
    }
  }
  if (errors.length > 0) {
    return { ok: false, error: errors[0].message, errors }
  }
  return { ok: true, snapshot }
}

export function createLocalStageStore(opts = {}) {
  const storage = opts.storage ?? getStorage()
  const key = opts.key ?? STAGE_SNAPSHOT_KEY
  const listeners = new Set()

  function notify(snap) {
    listeners.forEach((fn) => {
      try {
        fn(snap)
      } catch {
        /* isolate listener errors */
      }
    })
  }

  return {
    load() {
      if (!storage) return null
      try {
        const text = storage.getItem(key)
        if (!text) return null
        return deserializeStageSnapshot(JSON.parse(text))
      } catch {
        return null
      }
    },
    save(state) {
      if (!storage) return false
      try {
        const snap = serializeStageSnapshot(state)
        storage.setItem(key, JSON.stringify(snap))
        notify(snap)
        return true
      } catch {
        return false
      }
    },
    clear() {
      if (!storage) return false
      try {
        storage.removeItem(key)
        notify(null)
        return true
      } catch {
        return false
      }
    },
    subscribe(fn) {
      if (typeof fn !== 'function') return () => {}
      listeners.add(fn)
      return () => listeners.delete(fn)
    }
  }
}
