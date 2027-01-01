import { untrack } from 'svelte'
import { computeRailStripLayout } from '../layout/tab-strip-layout.js'
import { createTabPillController } from './tab-pill-controller.svelte.js'

export function createRailMotionController(host) {
  let lastHoriz = null
  const pills = createTabPillController({
    getPaneList: () => [{ id: 'rail', w: host.isHorizontal() ? 1 : 0 }],
    measureActiveRect: () => null,
    measureStripTargets: () => {
      const lenses = host.getLenses()
      const ids = lenses.map((l) => l.id)
      const activeIdx = ids.indexOf(host.getActiveLens())
      const peekIdx = host.isPrimaryOpen() ? ids.indexOf(host.getSidebarLens()) : -1
      const horiz = Boolean(host.isHorizontal())
      const st = computeRailStripLayout({
        items: ids,
        activeIndex: activeIdx >= 0 ? activeIdx : 0,
        peekIndex: peekIdx,
        horizontal: horiz,
        itemSize: 32,
        gap: 4
      })
      return { ...st, axis: horiz ? 'x' : 'y' }
    },
    getTabMotion: () => host.getTabMotion(),
    getCollapseInactiveTabs: () => false,
    shouldSnapExtra: () => Boolean(host.getStructuralSnap()) || (lastHoriz !== null && lastHoriz !== Boolean(host.isHorizontal())),
    nowMs: host.nowMs,
    requestFrame: host.requestFrame,
    cancelFrame: host.cancelFrame
  })

  function sync() {
    untrack(() => {
      const horiz = Boolean(host.isHorizontal())
      if (pills.size === 0 || (lastHoriz !== null && lastHoriz !== horiz) || host.getStructuralSnap() || host.getTabMotion().snap) {
        lastHoriz = horiz
        pills.snapAll()
        return
      }
      lastHoriz = horiz
      pills.animate('pointer')
    })
  }

  return {
    get activePill() { return pills.get('rail') },
    get peekPill() { return pills.getPeek('rail') },
    getItem(id) { return pills.getTab('rail', id) },
    getOpacity(id) { return pills.getTab('rail', id)?.opacity ?? 1 },
    get addPos() {
      const span = pills.getStripWidth('rail')
      if (span == null) return null
      return host.isHorizontal() ? { x: span + 4, y: 0 } : { x: 0, y: span + 4 }
    },
    get stripSpan() {
      const span = pills.getStripWidth('rail')
      return span != null ? span + 4 + 32 : 0
    },
    snapAll: () => pills.snapAll(),
    sync,
    dispose: () => pills.cancel()
  }
}