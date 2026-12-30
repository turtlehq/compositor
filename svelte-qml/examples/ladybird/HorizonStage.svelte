<script>
  // Spike: Ladybird's page area as a Horizon layout driven by Svelte, rendered through
  // svelte-qml into a QQuickWidget. `bridge` is the host's HorizonStage QObject:
  //   state: { views: [{ id, title }], currentViewId }
  //   createTab(), selectView(id), closeTab(id), closePane(ids), setContentRects(rects)
  // The native side owns the tabs and pages; this component owns the pane layout.
  import { untrack } from 'svelte'
  import { fromQml } from '../../src/from-qml.js'
  import Stage from '../horizon/Stage.svelte'
  import { applyHorizonPalette, turtlePalette } from '../horizon/palette.js'
  import {
    addPaneToLayout,
    collectTabViewIds,
    ensureTabGroupIds,
    findTabGroupForViewId,
    removeViewFromLayout,
    splitNewPaneInLayout,
  } from '../../src/vendor/horizon-core.js'

  let { bridge = null } = $props()

  const bridgeState = fromQml(bridge, 'state', { views: [], currentViewId: '' })

  applyHorizonPalette(turtlePalette('dark'))

  let config = $state({ root: null })
  let viewTitles = $state({})
  // The Stage's ready effect runs inside its own tracking scope; keeping the api non-reactive means
  // reading it in handleStageReady (or assigning it there) never makes Stage's effect re-run itself.
  let stageApi = null

  let lastFocusView = null
  let lastNativeCurrent = null

  function walkPanes(node, fn) {
    if (!node) return
    if (Array.isArray(node.tabs)) {
      fn(node)
      return
    }
    for (const child of node.views ?? []) walkPanes(child, fn)
  }

  function fixPaneActives(root, previous) {
    walkPanes(root, (pane) => {
      const prev = previous.get(pane.id)
      if (!prev) return
      if (prev.activeId) {
        const index = pane.tabs.indexOf(prev.activeId)
        if (index >= 0) {
          pane.activeTabIndex = index
          return
        }
      }
      pane.activeTabIndex = Math.max(0, Math.min(pane.activeTabIndex ?? 0, pane.tabs.length - 1))
    })
  }

  function reconcile(views, currentId) {
    const liveIds = views.map((view) => view.id)
    const live = new Set(liveIds)

    let next = config ? { ...config, root: config.root } : { root: null }
    if (next.root) ensureTabGroupIds(next.root)

    // Remember each pane's active view before removing gone tabs.
    const previousActives = new Map()
    walkPanes(next.root, (pane) => {
      previousActives.set(pane.id, {
        activeId: pane.tabs[pane.activeTabIndex] ?? null,
        index: pane.activeTabIndex ?? 0,
      })
    })

    // Remove views that no longer exist natively.
    const configured = collectTabViewIds(next)
    for (const id of configured) {
      if (live.has(id)) continue
      const removed = removeViewFromLayout(next, id)
      if (!removed.root) {
        next = { root: null }
        break
      }
      next = removed
    }
    if (next.root) fixPaneActives(next.root, previousActives)

    // Add views that appeared natively (e.g. Ctrl+T) on top of what we have.
    if (liveIds.length > 0) {
      if (!next.root) {
        const activeIndex = Math.max(0, liveIds.indexOf(currentId))
        next = { root: { tabs: [...liveIds], activeTabIndex: activeIndex } }
      } else {
        const present = new Set(collectTabViewIds(next))
        const anchor =
          lastFocusView && present.has(lastFocusView)
            ? lastFocusView
            : currentId && present.has(currentId)
              ? currentId
              : present.values().next().value ?? null
        for (const id of liveIds) {
          if (present.has(id)) continue
          next = addPaneToLayout(next, anchor, id)
          present.add(id)
        }
      }
    }

    if (next.root && currentId) {
      const pane = findTabGroupForViewId(next.root, currentId)
      if (pane) pane.activeTabIndex = pane.tabs.indexOf(currentId)
    }

    if (next.root) ensureTabGroupIds(next.root, config?.root ?? null)
    config = next

    const titles = {}
    for (const view of views) titles[view.id] = view.title ?? view.id
    viewTitles = titles
  }

  // Apply native tab state (adds, closes, titles, external selection) to the pane layout.
  $effect(() => {
    const state = $bridgeState ?? { views: [], currentViewId: '' }
    const views = state.views ?? []
    const currentId = state.currentViewId ?? ''
    untrack(() => reconcile(views, currentId))
  })

  // When the native current tab changes, focus its pane and make its active view current.
  $effect(() => {
    const currentId = $bridgeState?.currentViewId ?? ''
    if (!currentId || currentId === lastNativeCurrent) return
    lastNativeCurrent = currentId
    if (stageApi?.activateView) stageApi.activateView(currentId)
  })

  function handleFocusView(viewId) {
    if (!viewId || viewId === lastFocusView) return
    lastFocusView = viewId
    bridge?.selectView?.(viewId)
  }

  function createAndInsertTab(targetConfig) {
    const newId = bridge?.createTab?.()
    if (!newId) return null
    const prev = config.root
    const result = splitNewPaneInLayout(config, targetConfig, 'right', newId, { maxDepth: 6 })
    return { newId, prev, result }
  }

  function handleAddTab(paneConfig) {
    const newId = bridge?.createTab?.()
    if (!newId) return
    if (findTabGroupForViewId(config.root, newId)) return
    const prev = config.root
    paneConfig.tabs.push(newId)
    paneConfig.activeTabIndex = paneConfig.tabs.length - 1
    ensureTabGroupIds(config.root, prev)
    config = { ...config }
  }

  function handleSplitPane(viewId, direction) {
    const newId = bridge?.createTab?.()
    if (!newId) return false
    const prev = config.root
    const result = splitNewPaneInLayout(config, viewId, direction, newId, { maxDepth: 6 })
    if (!result.newViewId) {
      bridge?.closeTab?.(newId)
      return false
    }
    ensureTabGroupIds(result.config.root, prev)
    config = result.config
    return true
  }

  function handleCloseTab(viewId) {
    bridge?.closeTab?.(viewId)
  }

  function handleClosePane(viewIds) {
    if (!viewIds || viewIds.length === 0) return
    if (bridge?.closePane) {
      bridge.closePane(viewIds)
    } else {
      for (const id of viewIds) bridge?.closeTab?.(id)
    }
  }

  function handleContentRects(rects) {
    bridge?.setContentRects?.(rects)
  }

  function handleOccluderRects(rects) {
    bridge?.setOccluderRects?.(rects)
  }

  function handleStageReady(api) {
    // Stage's onStageReady effect can re-run whenever the layout changes (callbacks it passes read
    // reactive state in the caller's effect scope), so only sync the native current tab on first ready.
    const first = !stageApi
    stageApi = api
    if (!first) return
    const currentId = untrack(() => $bridgeState?.currentViewId ?? '')
    if (currentId) api.activateView?.(currentId)
  }
</script>

<box class="flex flex-col w-full h-full min-h-0 bg-[#16161a]">
  <Stage
    bind:config
    motion="none"
    material="solid"
    outerPadding={0}
    plainViews={true}
    {viewTitles}
    onStageReady={handleStageReady}
    onFocusView={handleFocusView}
    onContentRects={handleContentRects}
    onOccluderRects={handleOccluderRects}
    onSplitPane={handleSplitPane}
    onAddTab={handleAddTab}
    onCloseTab={handleCloseTab}
    onClosePane={handleClosePane} />
</box>
