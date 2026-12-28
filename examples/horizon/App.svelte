<script>
  import { setTheme } from '#platform'
  import { Button } from '../../src/ui/index.js'
  import {
    cloneConfig,
    computeLayoutRects,
    ensureTabGroupIds,
    findTabGroupForViewId,
    removeViewFromLayout,
    splitNewPaneInLayout
  } from '../../src/vendor/horizon-core.js'
  import Stage from './Stage.svelte'
  import { HORIZON_METRICS, HORIZON_THEME } from './tokens.js'

  setTheme(HORIZON_THEME)

  function makeThreePaneConfig() {
    return {
      root: {
        direction: 'horizontal',
        splitPoints: [0.45],
        views: [
          { id: 'p-main', tabs: ['v-main'], activeTabIndex: 0 },
          {
            direction: 'vertical',
            splitPoints: [0.5],
            views: [
              { id: 'p-top', tabs: ['v-top'], activeTabIndex: 0 },
              { id: 'p-bot', tabs: ['v-bot'], activeTabIndex: 0 }
            ]
          }
        ]
      }
    }
  }

  function makeSevenPaneConfig() {
    return {
      root: {
        direction: 'horizontal',
        splitPoints: [0.3, 0.7],
        views: [
          {
            direction: 'vertical',
            splitPoints: [0.5],
            views: [
              { id: 'p0', tabs: ['v0'], activeTabIndex: 0 },
              { id: 'p1', tabs: ['v1'], activeTabIndex: 0 }
            ]
          },
          {
            direction: 'vertical',
            splitPoints: [0.34, 0.67],
            views: [
              { id: 'p2', tabs: ['v2'], activeTabIndex: 0 },
              { id: 'p3', tabs: ['v3'], activeTabIndex: 0 },
              { id: 'p4', tabs: ['v4'], activeTabIndex: 0 }
            ]
          },
          {
            direction: 'vertical',
            splitPoints: [0.5],
            views: [
              { id: 'p5', tabs: ['v5'], activeTabIndex: 0 },
              { id: 'p6', tabs: ['v6'], activeTabIndex: 0 }
            ]
          }
        ]
      }
    }
  }

  const args = typeof Qt === 'undefined' ? [] : [...Qt.application.arguments]
  const startSeven = args.includes('--seven') || args.includes('--bench')

  let seq = 10
  let config = $state(startSeven ? makeSevenPaneConfig() : makeThreePaneConfig())
  let paneValues = $state({})

  const summary = $derived.by(() => {
    const solved = computeLayoutRects(config.root, { width: 1024, height: 620 }, HORIZON_METRICS)
    const rootRatio = config.root && config.root.splitPoints ? config.root.splitPoints[0] : 1
    return {
      count: solved.paneList.length,
      rootRatio: Number(rootRatio.toFixed(4))
    }
  })

  function setValue(paneId, value) {
    paneValues = { ...paneValues, [paneId]: value }
  }

  function handleSplitPane(viewId, direction) {
    const newId = `v-${++seq}`
    const prev = config.root
    const result = splitNewPaneInLayout(config, viewId, direction, newId, { maxDepth: 6 })
    if (!result.newViewId) return
    ensureTabGroupIds(result.config.root, prev)
    config = result.config
  }

  function handleClosePane(viewId) {
    const prev = config.root
    const next = removeViewFromLayout(config, viewId)
    if (!next.root) return
    ensureTabGroupIds(next.root, prev)
    config = next
  }

  function splitRoot() {
    const prev = config.root
    const newViewId = `v-${++seq}`
    const newPane = { id: `p-new-${seq}`, tabs: [newViewId], activeTabIndex: 0 }
    config = {
      root: {
        direction: 'horizontal',
        splitPoints: [0.5],
        views: [cloneConfig(config).root, newPane]
      }
    }
    ensureTabGroupIds(config.root, prev)
  }

  function moveMainPane() {
    // Move `p-main` to a new position at the right edge while keeping its exact `id`.
    if (!config.root) return
    const prev = config.root
    const mainGroup = findTabGroupForViewId(config.root, 'v-main')
    if (!mainGroup) return
    const without = removeViewFromLayout(config, 'v-main')
    if (!without.root) return
    const movedGroup = { id: mainGroup.id, tabs: [...mainGroup.tabs], activeTabIndex: mainGroup.activeTabIndex }
    const next = {
      root: {
        direction: 'horizontal',
        splitPoints: [0.65],
        views: [without.root, movedGroup]
      }
    }
    ensureTabGroupIds(next.root, prev)
    config = next
  }

  function closeNeighbor() {
    handleClosePane('v-bot')
  }

  function loadSeven() {
    config = makeSevenPaneConfig()
  }

  function reset() {
    config = makeThreePaneConfig()
  }
</script>

<box class="flex flex-col w-full h-full bg-background">
  <box class="flex flex-row items-center justify-between gap-2 px-2 py-2 border-b border-border bg-card">
    <box class="flex flex-row items-center gap-2">
      <text class="text-xs font-semibold text-foreground">Horizon Stage</text>
      <text class="text-[11px] text-muted-foreground" objectName="pane-count">{`${summary.count} panes`}</text>
      <text class="text-[11px] text-muted-foreground" objectName="root-split-ratio">{`${summary.rootRatio}`}</text>
    </box>
    <box class="flex flex-row items-center gap-1">
      <Button variant="outline" size="sm" class="h-7 px-2.5" objectName="btn-split-root" onclick={splitRoot}><text class="text-xs text-foreground">Split Root</text></Button>
      <Button variant="outline" size="sm" class="h-7 px-2.5" objectName="btn-move-pane" onclick={moveMainPane}><text class="text-xs text-foreground">Move Main</text></Button>
      <Button variant="outline" size="sm" class="h-7 px-2.5" objectName="btn-close-neighbor" onclick={closeNeighbor}><text class="text-xs text-foreground">Close Bot</text></Button>
      <Button variant="outline" size="sm" class="h-7 px-2.5" objectName="btn-7-panes" onclick={loadSeven}><text class="text-xs text-foreground">7 Panes</text></Button>
      <Button variant="ghost" size="sm" class="h-7 px-2.5" objectName="btn-reset" onclick={reset}><text class="text-xs text-muted-foreground">Reset</text></Button>
    </box>
  </box>

  <Stage
    bind:config
    {paneValues}
    benchMode={args.includes('--bench')}
    onValueChange={setValue}
    onSplitPane={handleSplitPane}
    onClosePane={handleClosePane} />
</box>

