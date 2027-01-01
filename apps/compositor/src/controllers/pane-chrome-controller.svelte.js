import {
  animatedSidebarDescriptor,
  animatedTabbarHeight,
  animatedTabbarMetrics,
  animatedToolbarHeight,
  chromeRowForPane,
  contentOptsForPane,
  isPaneSidebarOpen,
  nextSidebarPresence,
  nextTabbarPresence,
  nextToolbarPresence,
  openSidebarSpecsForPane,
  sidebarRectsForPane,
  stepSidebarPresenceMap,
  stepTabbarPresenceMap,
  stepToolbarPresenceMap,
  togglePaneSidebarMap
} from '../motion/pane-chrome-presence.js'

/**
 * Shared reactive controller for pane toolbar, tab-bar, and sidebar presence
 * animations across Stage.svelte and GroupContent.svelte.
 */
export function createPaneChromeController(opts) {
  let toolbarRaf = 0
  let toolbarInitialized = false
  let toolbarPresence = $state(new Map())

  let tabbarRaf = 0
  let tabbarInitialized = false
  let tabbarPresence = $state(new Map())

  let sidebarRaf = 0
  let sidebarInitialized = false
  let sidebarPresence = $state(new Map())

  function stepToolbarPresence() {
    toolbarRaf = 0
    if (toolbarPresence.size === 0) return
    const { next, animating } = stepToolbarPresenceMap(toolbarPresence, opts.nowMs())
    toolbarPresence = next
    if (animating) toolbarRaf = opts.requestFrame(stepToolbarPresence)
  }

  function stepTabbarPresence() {
    tabbarRaf = 0
    if (tabbarPresence.size === 0) return
    const { next, animating } = stepTabbarPresenceMap(tabbarPresence, opts.nowMs())
    tabbarPresence = next
    if (animating) tabbarRaf = opts.requestFrame(stepTabbarPresence)
  }

  function stepSidebarPresence() {
    sidebarRaf = 0
    if (sidebarPresence.size === 0) return
    const { next, animating } = stepSidebarPresenceMap(sidebarPresence, opts.nowMs())
    sidebarPresence = next
    opts.onSidebarPresenceChange?.(next)
    if (animating) sidebarRaf = opts.requestFrame(stepSidebarPresence)
  }

  return {
    toolbarEntry(paneId) {
      return toolbarPresence.get(paneId)
    },
    chromeRow(pane) {
      return chromeRowForPane(pane, opts.getViewToolbars(), opts.getViewSidebars())
    },
    toolbarHeight(pane) {
      return animatedToolbarHeight(
        pane,
        toolbarPresence,
        opts.getViewToolbars(),
        opts.getToolbarHeight(),
        opts.getViewSidebars()
      )
    },
    tabbarMetrics(pane) {
      return animatedTabbarMetrics(pane, tabbarPresence, opts.getTabBarHeight())
    },
    tabbarHeight(pane) {
      return animatedTabbarHeight(pane, tabbarPresence, opts.getTabBarHeight())
    },
    contentOpts(pane) {
      return contentOptsForPane(
        pane,
        opts.getMetrics(),
        toolbarPresence,
        tabbarPresence,
        opts.getViewToolbars(),
        opts.getToolbarHeight(),
        opts.getViewSidebars(),
        opts.getTabBarHeight()
      )
    },
    isSidebarOpen(pane, side) {
      return isPaneSidebarOpen(
        pane,
        side,
        opts.getOpenMap(),
        opts.getKeyPrefix(),
        opts.getViewToolbars(),
        opts.getViewSidebars()
      )
    },
    toggleSidebar(pane, side) {
      const res = togglePaneSidebarMap(
        pane,
        side,
        opts.getOpenMap(),
        opts.getKeyPrefix(),
        opts.getViewToolbars(),
        opts.getViewSidebars()
      )
      if (!res) return
      opts.setOpenMap(res.nextMap)
      opts.onSidebarToggle?.(res.viewId, side, res.next, pane.id)
    },
    sidebarDescriptor(pane, side) {
      return animatedSidebarDescriptor(
        pane,
        side,
        sidebarPresence,
        opts.getOpenMap(),
        opts.getKeyPrefix(),
        opts.getViewToolbars(),
        opts.getViewSidebars()
      )
    },
    openSidebarSpecs(pane) {
      return openSidebarSpecsForPane(
        pane,
        sidebarPresence,
        opts.getOpenMap(),
        opts.getKeyPrefix(),
        opts.getViewToolbars(),
        opts.getViewSidebars()
      )
    },
    sidebarRects(pane) {
      return sidebarRectsForPane(
        pane,
        opts.getMetrics(),
        toolbarPresence,
        tabbarPresence,
        sidebarPresence,
        opts.getOpenMap(),
        opts.getKeyPrefix(),
        opts.getViewToolbars(),
        opts.getToolbarHeight(),
        opts.getViewSidebars(),
        opts.getTabBarHeight()
      )
    },
    contentRect(pane) {
      return sidebarRectsForPane(
        pane,
        opts.getMetrics(),
        toolbarPresence,
        tabbarPresence,
        sidebarPresence,
        opts.getOpenMap(),
        opts.getKeyPrefix(),
        opts.getViewToolbars(),
        opts.getToolbarHeight(),
        opts.getViewSidebars(),
        opts.getTabBarHeight()
      ).content
    },
    reconcileBars(panes, { durationMs, curveName, snap }) {
      const now = opts.nowMs()
      const tb = nextToolbarPresence(panes, toolbarPresence, toolbarInitialized, {
        now,
        durationMs,
        curveName,
        snap,
        toolbarHeight: opts.getToolbarHeight(),
        viewToolbars: opts.getViewToolbars(),
        viewSidebars: opts.getViewSidebars()
      })
      toolbarInitialized = true
      toolbarPresence = tb.next
      if (tb.animating && !toolbarRaf) toolbarRaf = opts.requestFrame(stepToolbarPresence)

      const tab = nextTabbarPresence(panes, tabbarPresence, tabbarInitialized, {
        now,
        durationMs,
        curveName,
        snap,
        tabBarHeight: opts.getTabBarHeight()
      })
      tabbarInitialized = true
      tabbarPresence = tab.next
      if (tab.animating && !tabbarRaf) tabbarRaf = opts.requestFrame(stepTabbarPresence)
    },
    reconcileSidebars(panes, { durationMs, curveName, snap }) {
      const res = nextSidebarPresence(panes, sidebarPresence, sidebarInitialized, {
        now: opts.nowMs(),
        durationMs,
        curveName,
        snap,
        openMap: opts.getOpenMap(),
        keyPrefix: opts.getKeyPrefix(),
        viewToolbars: opts.getViewToolbars(),
        viewSidebars: opts.getViewSidebars()
      })
      sidebarInitialized = true
      if (res.changed) {
        sidebarPresence = res.next
        opts.onSidebarPresenceChange?.(res.next)
      }
      if (res.animating && !sidebarRaf) sidebarRaf = opts.requestFrame(stepSidebarPresence)
    },
    cancel() {
      if (toolbarRaf) {
        opts.cancelFrame(toolbarRaf)
        toolbarRaf = 0
      }
      if (tabbarRaf) {
        opts.cancelFrame(tabbarRaf)
        tabbarRaf = 0
      }
      if (sidebarRaf) {
        opts.cancelFrame(sidebarRaf)
        sidebarRaf = 0
      }
    }
  }
}
