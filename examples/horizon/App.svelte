<script>
  import { setTheme } from '#platform'
  import { PRESS_MOTION } from '../../src/bits/mount-motion.js'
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

  const INITIAL_TITLES = {
    'v-main': 'Editor',
    'v-notes': 'Notes',
    'v-top': 'Preview',
    'v-bot': 'Logs',
    v0: 'Explorer',
    v1: 'Search',
    v2: 'Editor',
    v3: 'Diff',
    v4: 'Terminal',
    v5: 'Preview',
    v6: 'Inspector'
  }

  function makeThreePaneConfig() {
    return {
      root: {
        direction: 'horizontal',
        splitPoints: [0.48],
        views: [
          { id: 'p-main', tabs: ['v-main', 'v-notes'], activeTabIndex: 0 },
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

  const MOTION_TIERS = ['full', 'reduced', 'none']

  let seq = 10
  let config = $state(startSeven ? makeSevenPaneConfig() : makeThreePaneConfig())
  let viewValues = $state({})
  let viewTitles = $state({ ...INITIAL_TITLES })
  let motionTier = $state('full')
  let stageApi = null

  const summary = $derived.by(() => {
    const solved = computeLayoutRects(config.root, { width: 1024, height: 620 }, HORIZON_METRICS)
    const rootRatio = config.root && config.root.splitPoints ? config.root.splitPoints[0] : 1
    let tabCount = 0
    for (let i = 0; i < solved.paneList.length; i++) {
      tabCount += solved.paneList[i].config.tabs.length
    }
    return {
      count: solved.paneList.length,
      tabs: tabCount,
      rootRatio: Number(rootRatio.toFixed(4))
    }
  })

  function setValue(viewId, value) {
    viewValues = { ...viewValues, [viewId]: value }
  }

  function handleAddTab(paneConfig) {
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    paneConfig.tabs.push(newId)
    paneConfig.activeTabIndex = paneConfig.tabs.length - 1
    config = { ...config }
  }

  function handleSplitPane(viewId, direction) {
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    const prev = config.root
    const result = splitNewPaneInLayout(config, viewId, direction, newId, { maxDepth: 6 })
    if (!result.newViewId) return false
    ensureTabGroupIds(result.config.root, prev)
    config = result.config
    return true
  }

  function handleCloseTab(viewId) {
    const prev = config.root
    const next = removeViewFromLayout(config, viewId)
    if (!next.root) return
    ensureTabGroupIds(next.root, prev)
    config = next
  }

  function cycleMotion() {
    const i = MOTION_TIERS.indexOf(motionTier)
    motionTier = MOTION_TIERS[(i + 1) % MOTION_TIERS.length]
  }

  function splitRoot() {
    stageApi?.captureBefore('pointer')
    const prev = config.root
    const newViewId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newViewId]: `Pane ${seq}` }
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
    if (!config.root) return
    stageApi?.captureBefore('pointer')
    const prev = config.root
    const mainGroup = findTabGroupForViewId(config.root, 'v-main')
    if (!mainGroup) return
    const without = removeViewFromLayout(config, 'v-main')
    if (!without.root) return
    // Move just `v-main` (keeping its own pane id) to the right edge so `p-main`'s remaining tabs survive too.
    const movedGroup = { id: 'p-main-moved', tabs: ['v-main'], activeTabIndex: 0 }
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
    stageApi?.captureBefore('pointer')
    handleCloseTab('v-bot')
  }

  function loadSeven() {
    stageApi?.captureBefore('pointer')
    config = makeSevenPaneConfig()
  }

  function reset() {
    stageApi?.captureBefore('pointer')
    config = makeThreePaneConfig()
    viewTitles = { ...INITIAL_TITLES }
  }
</script>

<box class="flex flex-col w-full h-full bg-background">
  <box class="flex flex-row items-center justify-between gap-2 px-2 py-2 border-b border-border bg-card">
    <box class="flex flex-row items-center gap-2">
      <text class="text-xs font-semibold text-foreground">Horizon Stage</text>
      <text class="text-[11px] text-muted-foreground" objectName="pane-count">{`${summary.count} panes`}</text>
      <text class="text-[11px] text-muted-foreground" objectName="tab-count">{`${summary.tabs} tabs`}</text>
      <text class="text-[11px] text-muted-foreground" objectName="root-split-ratio">{`${summary.rootRatio}`}</text>
    </box>
    <box class="flex flex-row items-center gap-1">
      <Button variant="outline" size="sm" class={`h-7 px-2.5 ${PRESS_MOTION}`} objectName="btn-motion-tier" onclick={cycleMotion}><text class="text-xs text-foreground">{`Motion: ${motionTier}`}</text></Button>
      <Button variant="outline" size="sm" class={`h-7 px-2.5 ${PRESS_MOTION}`} objectName="btn-split-root" onclick={splitRoot}><text class="text-xs text-foreground">Split Root</text></Button>
      <Button variant="outline" size="sm" class={`h-7 px-2.5 ${PRESS_MOTION}`} objectName="btn-move-pane" onclick={moveMainPane}><text class="text-xs text-foreground">Move Main</text></Button>
      <Button variant="outline" size="sm" class={`h-7 px-2.5 ${PRESS_MOTION}`} objectName="btn-close-neighbor" onclick={closeNeighbor}><text class="text-xs text-foreground">Close Bot</text></Button>
      <Button variant="outline" size="sm" class={`h-7 px-2.5 ${PRESS_MOTION}`} objectName="btn-7-panes" onclick={loadSeven}><text class="text-xs text-foreground">7 Panes</text></Button>
      <Button variant="ghost" size="sm" class={`h-7 px-2.5 ${PRESS_MOTION}`} objectName="btn-reset" onclick={reset}><text class="text-xs text-muted-foreground">Reset</text></Button>
    </box>
  </box>

  <Stage
    bind:config
    motion={motionTier}
    {viewValues}
    {viewTitles}
    benchMode={args.includes('--bench')}
    onStageReady={(api) => { stageApi = api }}
    onValueChange={setValue}
    onSplitPane={handleSplitPane}
    onAddTab={handleAddTab}
    onCloseTab={handleCloseTab} />
</box>
