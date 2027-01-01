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
      railLenses: s.railLenses,
      activeLens: s.activeLens,
      material: s.material,
      rim: s.rim,
      motionTier: s.motionTier,
      collapseInactiveTabs: Boolean(s.collapseInactiveTabs),
      collapseAllTabs: Boolean(s.collapseAllTabs)
    })
  )
}

export function deserializeStageSnapshot(raw) {
  if (!isObj(raw) || !Array.isArray(raw.desks)) return null
  const desks = raw.desks.filter(isObj)
  if (!desks.length) return null
  const activeDesk = Number.isInteger(raw.activeDesk) && raw.activeDesk >= 0 && raw.activeDesk < desks.length ? raw.activeDesk : 0
  const railLenses = normalizeRailLenses(raw.railLenses)
  const activeLens = typeof raw.activeLens === 'string' && railLenses.some((l) => l.id === raw.activeLens) ? raw.activeLens : 'workbench'
  return {
    version: STAGE_SNAPSHOT_VERSION,
    activeDesk,
    desks,
    deskNames: optArrLen(raw.deskNames, desks.length),
    deskIcons: optArrLen(raw.deskIcons, desks.length),
    groupLayouts: optObj(raw.groupLayouts) ?? {},
    pinConfig: optObj(raw.pinConfig) ?? { root: null },
    viewTitles: optObj(raw.viewTitles),
    viewIcons: optObj(raw.viewIcons),
    viewFavicons: optObj(raw.viewFavicons),
    railLenses,
    activeLens,
    material: raw.material === 'solid' || raw.material === 'glass' ? raw.material : 'glass',
    rim: raw.rim === 'lit' || raw.rim === 'hairline' ? raw.rim : 'hairline',
    motionTier: raw.motionTier === 'full' || raw.motionTier === 'reduced' || raw.motionTier === 'none' ? raw.motionTier : 'full',
    collapseInactiveTabs: raw.collapseInactiveTabs !== undefined ? Boolean(raw.collapseInactiveTabs) : true,
    collapseAllTabs: Boolean(raw.collapseAllTabs)
  }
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
