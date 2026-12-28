<script>
  import {
    getRect,
    onMoved,
    onWindowKeyDown,
    pointOf,
    releasePointerCapture,
    setPointerCapture,
    setTheme
  } from '#platform'
  import {
    buildNodeParentMap,
    cloneConfig,
    collectTabViewIds,
    computeLayoutRects,
    ensureTabGroupIds,
    findFirstTabGroup,
    findTabGroupForViewId,
    paneMidpoint,
    removeViewFromLayout,
    splitNewPaneInLayout
  } from '../../src/vendor/horizon-core.js'
  import { easeLayout } from '../../src/vendor/formula-motion.js'
  import Stage from './Stage.svelte'
  import { HL, HL_GLASS, HORIZON_METRICS, HORIZON_THEME } from './tokens.js'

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
    v6: 'Inspector',
    'v-pin-note': 'Quick Note',
    'd2-scratch': 'Scratchpad.md',
    'd2-logs': 'Logs',
    'd3-shell': 'Shell',
    'd3-notes': 'notes.md',
    'd4-inbox': 'inbox.md',
    'd4-outbox': 'outbox.md',
    'd5-editor': 'Editor',
    'd5-preview': 'Preview'
  }

  const INITIAL_ICONS = {
    'v-main': 'code',
    'v-notes': 'file',
    'v-top': 'circle',
    'v-bot': 'terminal',
    v0: 'folder',
    v1: 'search',
    v2: 'code',
    v3: 'code',
    v4: 'terminal',
    v5: 'circle',
    v6: 'layers',
    'v-pin-note': 'pin',
    'd2-scratch': 'file',
    'd2-logs': 'terminal',
    'd3-shell': 'terminal',
    'd3-notes': 'file',
    'd4-inbox': 'file',
    'd4-outbox': 'file',
    'd5-editor': 'code',
    'd5-preview': 'circle'
  }

  // Default material/backdrop from the mockup (DEFAULT_APP_SETTINGS):
  // glass over Mountain Dusk with the lit rim. Toggles in the status bar flip
  // back to the solid/hairline fixture look.
  const WALLPAPER_SRC =
    typeof Qt !== 'undefined' && typeof Qt.resolvedUrl === 'function'
      ? Qt.resolvedUrl('examples/horizon/assets/mountain-dusk.jpg')
      : '/examples/horizon/assets/mountain-dusk.jpg'

  // Sidebar widths
  const LEFT_SIDEBAR_W = 220
  const RIGHT_SIDEBAR_W = 240

  // Status-bar mini-card control (mockup .ctrl-btn): 28px tall, radius 4, subtle plate.
  const STATUS_BTN_LABEL =
    'text-[11px] font-medium text-[#9a918a] group-hover:text-[#ece7e2]'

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
  const startOverflow = args.includes('--overflow')
  const startPinMode = args.includes('--pin-dock') ? 'dock' : args.includes('--pin') ? 'modal' : null
  const startSidebars = args.includes('--sidebars')
  const startGroup = args.includes('--group')

  const MOTION_TIERS = ['full', 'reduced', 'none']

  // Dev arg `--overflow`: ten tabs in p-main (mirrors the tab-strip-overflow fixture).
  const OVERFLOW_TITLES = {
    o1: 'alpha-one.md',
    o2: 'alpha-two.ts',
    o3: 'alpha-three.css',
    o4: 'alpha-four.json',
    o5: 'alpha-five.ts',
    o6: 'alpha-six.md',
    o7: 'alpha-seven.css',
    o8: 'alpha-eight.ts',
    o9: 'alpha-nine.md',
    o10: 'alpha-ten.json'
  }
  const OVERFLOW_ICONS = {
    o1: 'file',
    o2: 'code',
    o3: 'code',
    o4: 'file',
    o5: 'code',
    o6: 'file',
    o7: 'code',
    o8: 'code',
    o9: 'file',
    o10: 'file'
  }
  function makeOverflowConfig() {
    return {
      root: {
        direction: 'horizontal',
        splitPoints: [0.5],
        views: [
          {
            id: 'p-main',
            tabs: ['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'o8', 'o9', 'o10'],
            activeTabIndex: 7
          },
          {
            id: 'p-right',
            tabs: ['v-top', 'v-bot'],
            activeTabIndex: 0
          }
        ]
      }
    }
  }

  const DESK_COUNT = 5
  const DESK_ICONS = ['layers', 'file', 'terminal', 'folder', 'code']

  function makeDeskConfig(index) {
    if (index === 0) {
      return startOverflow ? makeOverflowConfig() : startSeven ? makeSevenPaneConfig() : makeThreePaneConfig()
    }
    if (index === 1) {
      return {
        root: {
          direction: 'horizontal',
          splitPoints: [0.56],
          views: [
            { id: 'd2-p1', tabs: ['d2-scratch'], activeTabIndex: 0 },
            { id: 'd2-p2', tabs: ['d2-logs'], activeTabIndex: 0 }
          ]
        }
      }
    }
    if (index === 2) {
      return { root: { id: 'd3-p1', tabs: ['d3-shell', 'd3-notes'], activeTabIndex: 0 } }
    }
    if (index === 3) {
      return {
        root: {
          direction: 'horizontal',
          splitPoints: [0.5],
          views: [
            { id: 'd4-p1', tabs: ['d4-inbox'], activeTabIndex: 0 },
            { id: 'd4-p2', tabs: ['d4-outbox'], activeTabIndex: 0 }
          ]
        }
      }
    }
    return {
      root: {
        direction: 'vertical',
        splitPoints: [0.62],
        views: [
          { id: 'd5-p1', tabs: ['d5-editor'], activeTabIndex: 0 },
          { id: 'd5-p2', tabs: ['d5-preview'], activeTabIndex: 0 }
        ]
      }
    }
  }

  let seq = 100
  let desks = $state(Array.from({ length: DESK_COUNT }, (_, i) => makeDeskConfig(i)))
  let activeDesk = $state(0)
  let config = $state(makeDeskConfig(0))
  let viewValues = $state({})
  let viewTitles = $state(startOverflow ? { ...INITIAL_TITLES, ...OVERFLOW_TITLES } : { ...INITIAL_TITLES })
  let viewIcons = $state(startOverflow ? { ...INITIAL_ICONS, ...OVERFLOW_ICONS } : { ...INITIAL_ICONS })
  let motionTier = $state('full')
  let material = $state('glass')
  let rim = $state('lit')
  let collapseInactiveTabs = $state(!startOverflow)
  let settingsOpen = $state(false)
  let leftOpen = $state(startSidebars)
  let rightOpen = $state(startSidebars)
  let leftW = $state(startSidebars ? LEFT_SIDEBAR_W : 0)
  let rightW = $state(startSidebars ? RIGHT_SIDEBAR_W : 0)
  const sidebarAnims = { left: 0, right: 0 }
  let stageApi = null

  // Persistent pinned overlay (modal ↔ dock) with its own full layout stage.
  let pinOpen = $state(false)
  let pinMode = $state('modal')
  let pinDockWidth = $state(380)
  let pinRect = $state({ x: 0, y: 0, w: 0, h: 0 })
  let pinConfig = $state({ root: null })
  let pinResize = null
  let pinAnimRaf = 0
  let pinBootstrapped = false

  // Group tabs: group view id -> nested LayoutConfig.
  let groupLayouts = $state({})
  let groupSeq = 0
  let groupBootstrapped = false

  // Shell geometry for the glass backdrop: the blurred wallpaper copy inside the
  // L1 workspace card is aligned 1:1 with the sharp L0 wallpaper behind it.
  let rootNode = null
  let wsNode = null
  let rootSize = $state({ width: 1440, height: 900 })
  let wsRect = $state({ x: 6, y: 40, w: 1428, h: 830 })

  const isGlass = $derived(material === 'glass')
  const statusBtnClass = $derived(
    isGlass
      ? `group flex flex-row items-center gap-[5px] h-7 px-[7px] rounded border border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}] shrink-0`
      : 'group flex flex-row items-center gap-[5px] h-7 px-[7px] rounded border border-[#5e5854]/35 bg-[#2e2b2a] hover:bg-[#3c3937] hover:border-[#5e5854]/65 shrink-0'
  )
  const cornerBtnClass = $derived(
    isGlass
      ? `flex items-center justify-center w-7 h-7 rounded border border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}] shrink-0`
      : 'flex items-center justify-center w-7 h-7 rounded border border-[#5e5854]/35 bg-[#2e2b2a] hover:bg-[#3c3937] hover:border-[#5e5854]/65 shrink-0'
  )
  const sidebarLook = $derived(
    isGlass
      ? `border border-[${HL_GLASS.borderLayer1}] bg-[#141313]/72`
      : `border border-[#5e5854]/45 bg-[${HL.layer1}]`
  )
  const sideBtnLook = $derived(
    isGlass
      ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
      : 'border-[#5e5854]/35 bg-[#2e2b2a] hover:bg-[#3c3937] hover:border-[#5e5854]/65'
  )
  const sideHoverLook = $derived(
    isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[#3c3937]'
  )
  const pinTabCount = $derived(pinConfig?.root ? (findFirstTabGroup(pinConfig.root)?.tabs?.length ?? 0) : 0)
  const pinDockInset = $derived(
    pinOpen && pinMode === 'dock'
      ? Math.max(260, Math.min(Math.floor(Math.max(320, wsRect.w) * 0.55), pinDockWidth)) + 6
      : 0
  )

  function measureShell() {
    if (rootNode) {
      const r = getRect(rootNode)
      if (r.width > 0 && r.height > 0) {
        if (Math.abs(r.width - rootSize.width) > 0.5 || Math.abs(r.height - rootSize.height) > 0.5) {
          rootSize = { width: r.width, height: r.height }
        }
      }
    }
    if (wsNode) {
      const w = getRect(wsNode)
      if (w.width > 0 && w.height > 0) {
        let changed = false
        if (
          Math.abs(w.x - wsRect.x) > 0.5 ||
          Math.abs(w.y - wsRect.y) > 0.5 ||
          Math.abs(w.width - wsRect.w) > 0.5 ||
          Math.abs(w.height - wsRect.h) > 0.5
        ) {
          wsRect = { x: w.x, y: w.y, w: w.width, h: w.height }
          changed = true
        }
        if (startPinMode && !pinBootstrapped) {
          pinBootstrapped = true
          pinMode = startPinMode
          togglePinOpen()
        } else if (changed && pinOpen && !pinResize && !pinAnimRaf) {
          pinRect = pinTargetRect(pinMode)
        }
      }
    }
  }

  function attachRoot(node) {
    rootNode = node
    measureShell()
    const off = onMoved(node, measureShell)
    return () => {
      off?.()
      if (rootNode === node) rootNode = null
    }
  }

  function attachWorkspace(node) {
    wsNode = node
    measureShell()
    const off = onMoved(node, measureShell)
    return () => {
      off?.()
      if (wsNode === node) wsNode = null
    }
  }

  function cycleMaterial() {
    material = material === 'glass' ? 'solid' : 'glass'
  }

  function cycleRim() {
    rim = rim === 'lit' ? 'hairline' : 'lit'
  }

  function animateSidebar(side, to) {
    if (sidebarAnims[side]) {
      cancelAnimationFrame(sidebarAnims[side])
      sidebarAnims[side] = 0
    }
    const from = side === 'left' ? leftW : rightW
    if (motionTier !== 'full' || Math.abs(to - from) < 0.5) {
      if (side === 'left') leftW = to
      else rightW = to
      return
    }
    const startedAt = Date.now()
    const dur = 220
    const step = () => {
      const raw = Math.min(1, (Date.now() - startedAt) / dur)
      const v = from + (to - from) * easeLayout(raw)
      if (side === 'left') leftW = v
      else rightW = v
      if (raw < 1) {
        sidebarAnims[side] = requestAnimationFrame(step)
      } else {
        sidebarAnims[side] = 0
        if (side === 'left') leftW = to
        else rightW = to
      }
    }
    step()
  }

  function toggleSidebar(side) {
    if (side === 'left') {
      leftOpen = !leftOpen
      animateSidebar('left', leftOpen ? LEFT_SIDEBAR_W : 0)
    } else {
      rightOpen = !rightOpen
      animateSidebar('right', rightOpen ? RIGHT_SIDEBAR_W : 0)
    }
  }

  function activateViewFromNav(viewId) {
    stageApi?.activateView?.(viewId)
  }

  function switchDesk(index) {
    if (index === activeDesk || index < 0 || index >= DESK_COUNT) return
    desks[activeDesk] = config
    activeDesk = index
    config = desks[index]
  }

  // ── Pin overlay (modal ↔ dock) ──
  function findPaneById(node, id) {
    if (!node || !id) return null
    if (Array.isArray(node.tabs)) return node.id === id ? node : null
    if (Array.isArray(node.views)) {
      for (let i = 0; i < node.views.length; i++) {
        const hit = findPaneById(node.views[i], id)
        if (hit) return hit
      }
    }
    return null
  }

  function pinTargetRect(mode) {
    const W = Math.max(320, wsRect.w)
    const H = Math.max(200, wsRect.h)
    if (mode === 'dock') {
      const w = Math.max(260, Math.min(Math.floor(W * 0.55), pinDockWidth))
      return { x: W - w - 6, y: 6, w, h: Math.max(140, H - 12) }
    }
    const w = Math.round(W * 0.75)
    const h = Math.round(H * 0.75)
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h }
  }

  function cancelPinAnim() {
    if (pinAnimRaf) {
      cancelAnimationFrame(pinAnimRaf)
      pinAnimRaf = 0
    }
  }

  function animatePinTo(target) {
    cancelPinAnim()
    if (motionTier !== 'full') {
      pinRect = target
      return
    }
    const from = { ...pinRect }
    const startedAt = Date.now()
    const dur = 280
    const step = () => {
      const raw = Math.min(1, (Date.now() - startedAt) / dur)
      const p = easeLayout(raw)
      pinRect = {
        x: from.x + (target.x - from.x) * p,
        y: from.y + (target.y - from.y) * p,
        w: from.w + (target.w - from.w) * p,
        h: from.h + (target.h - from.h) * p
      }
      if (raw < 1) {
        pinAnimRaf = requestAnimationFrame(step)
      } else {
        pinAnimRaf = 0
        pinRect = target
      }
    }
    step()
  }

  function ensurePinConfig() {
    const group = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    if (!group || group.tabs.length === 0) {
      pinConfig = { root: { id: 'p-pin', tabs: ['v-pin-note'], activeTabIndex: 0 } }
    }
  }

  function togglePinOpen() {
    if (!pinOpen) {
      ensurePinConfig()
      if (pinMode === 'dock') stageApi?.captureBefore('pointer')
      pinOpen = true
      pinRect = pinTargetRect(pinMode)
    } else {
      if (pinMode === 'dock') stageApi?.captureBefore('pointer')
      cancelPinAnim()
      pinOpen = false
    }
  }

  function togglePinMode() {
    if (!pinOpen) {
      pinMode = 'dock'
      ensurePinConfig()
      stageApi?.captureBefore('pointer')
      pinOpen = true
      pinRect = pinTargetRect('dock')
      return
    }
    const nextMode = pinMode === 'modal' ? 'dock' : 'modal'
    stageApi?.captureBefore('pointer')
    pinMode = nextMode
    animatePinTo(pinTargetRect(nextMode))
  }

  function handlePinActiveTab(paneId, viewId) {
    if (!viewId) return
    if (summary.tabs <= 1) {
      stageApi?.triggerShake(paneId)
      return
    }
    stageApi?.captureBefore('pointer')
    const prevRoot = config.root
    const nextWs = removeViewFromLayout(config, viewId)
    if (!nextWs.root) return
    ensureTabGroupIds(nextWs.root, prevRoot)
    config = nextWs

    const wasOpen = pinOpen
    if (!wasOpen && pinMode === 'dock') stageApi?.captureBefore('pointer')
    ensurePinConfig()
    const nextPin = cloneConfig(pinConfig)
    const group = findFirstTabGroup(nextPin.root)
    group.tabs.push(viewId)
    group.activeTabIndex = group.tabs.length - 1
    pinConfig = nextPin
    if (!wasOpen) {
      pinOpen = true
      pinRect = pinTargetRect(pinMode)
    }
  }

  function handleUnpinActiveTab(paneId, viewId) {
    if (!viewId || !pinConfig?.root) return
    const nextPin = removeViewFromLayout(pinConfig, viewId)
    const dest =
      findPaneById(config.root, stageApi?.getFocusedPaneId?.()) ??
      (config.root ? findFirstTabGroup(config.root) : null)
    if (dest) {
      stageApi?.captureBefore('pointer')
      const prev = config.root
      dest.tabs.push(viewId)
      dest.activeTabIndex = dest.tabs.length - 1
      ensureTabGroupIds(config.root, prev)
      config = { ...config }
    }
    if (!nextPin.root) {
      pinConfig = { root: null }
      pinOpen = false
    } else {
      ensureTabGroupIds(nextPin.root, pinConfig.root)
      pinConfig = nextPin
      if (pinMode === 'modal') pinOpen = false
    }
  }

  function handlePinAddTab(paneConfig) {
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    paneConfig.tabs.push(newId)
    paneConfig.activeTabIndex = paneConfig.tabs.length - 1
    pinConfig = { ...pinConfig }
  }

  function handlePinSplitPane(viewId, direction) {
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const prev = pinConfig.root
    const result = splitNewPaneInLayout(pinConfig, viewId, direction, newId, { maxDepth: 6 })
    if (!result.newViewId) return false
    ensureTabGroupIds(result.config.root, prev)
    pinConfig = result.config
    return true
  }

  function handlePinCloseTab(viewId) {
    const prev = pinConfig.root
    const next = removeViewFromLayout(pinConfig, viewId)
    if (!next.root) {
      pinConfig = { root: null }
      pinOpen = false
      dropGroupLayouts([viewId])
      return
    }
    ensureTabGroupIds(next.root, prev)
    pinConfig = next
    dropGroupLayouts([viewId])
  }

  function handlePinClosePane(tabIds) {
    if (!tabIds || tabIds.length === 0) return
    const prev = pinConfig.root
    let next = pinConfig
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(next, tabIds[i])
      if (!res.root) {
        pinConfig = { root: null }
        pinOpen = false
        dropGroupLayouts(tabIds)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, prev)
    pinConfig = next
    dropGroupLayouts(tabIds)
  }

  function onPinResizeDown(ev) {
    if (pinMode !== 'dock') return
    pinResize = { node: ev.currentTarget, pointerId: ev.pointerId }
    setPointerCapture(ev.currentTarget, ev.pointerId)
  }

  function onPinResizeMove(ev) {
    if (!pinResize) return
    const pt = pointOf(ev)
    const cardRight = wsRect.x + wsRect.w
    const maxW = Math.max(260, Math.floor(Math.max(320, wsRect.w) * 0.55))
    const w = Math.max(260, Math.min(maxW, Math.round(cardRight - pt.x - 6)))
    if (w !== pinDockWidth) {
      cancelPinAnim()
      pinDockWidth = w
      pinRect = pinTargetRect('dock')
    }
  }

  function onPinResizeUp() {
    if (!pinResize) return
    const { node, pointerId } = pinResize
    pinResize = null
    releasePointerCapture(node, pointerId)
  }

  function pinFocusedWorkspaceTab() {
    const pid = stageApi?.getFocusedPaneId?.()
    const group =
      findPaneById(config.root, pid) ?? (config.root ? findFirstTabGroup(config.root) : null)
    if (!group) return
    const vid = group.tabs[group.activeTabIndex]
    if (vid) handlePinActiveTab(group.id, vid)
  }

  $effect(() => {
    if (startGroup && !groupBootstrapped) {
      groupBootstrapped = true
      handleNewGroupTab('p-main')
    }
  })

  $effect(() => {
    const off = onWindowKeyDown((ev) => {
      const k = ev.key
      // Qt swaps Ctrl/Meta on macOS: Command arrives as ctrlKey there.
      const cmd = (ev.metaKey || ev.ctrlKey) && !ev.altKey
      if (cmd) {
        if (k === '/') {
          ev.preventDefault?.()
          togglePinOpen()
          return
        }
        if (k === ',') {
          ev.preventDefault?.()
          stageApi?.switchFocusedTab?.(-1)
          return
        }
        if (k === '.') {
          ev.preventDefault?.()
          stageApi?.switchFocusedTab?.(1)
          return
        }
        return
      }
      if (!ev.altKey || ev.metaKey || ev.ctrlKey) return
      if (k === '/') {
        ev.preventDefault?.()
        togglePinOpen()
        return
      }
      if (k === ',') {
        ev.preventDefault?.()
        stageApi?.moveFocusedTab?.(-1)
        return
      }
      if (k === '.') {
        ev.preventDefault?.()
        stageApi?.moveFocusedTab?.(1)
        return
      }
      if (k === 'p' || k === 'P') {
        ev.preventDefault?.()
        if (ev.shiftKey) pinFocusedWorkspaceTab()
        else togglePinMode()
      }
    })
    return () => off?.()
  })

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

  const paneGroups = $derived.by(() => {
    if (!config?.root) return []
    const solved = computeLayoutRects(config.root, { width: 1024, height: 620 }, HORIZON_METRICS)
    return solved.paneList.map((p) => ({
      id: p.id,
      activeId: p.config.tabs[p.config.activeTabIndex] ?? null,
      tabs: [...p.config.tabs]
    }))
  })

  function setValue(viewId, value) {
    viewValues = { ...viewValues, [viewId]: value }
  }

  function handleAddTab(paneConfig) {
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    paneConfig.tabs.push(newId)
    paneConfig.activeTabIndex = paneConfig.tabs.length - 1
    config = { ...config }
  }

  function handleSplitPane(viewId, direction) {
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const prev = config.root
    const result = splitNewPaneInLayout(config, viewId, direction, newId, { maxDepth: 6 })
    if (!result.newViewId) return false
    ensureTabGroupIds(result.config.root, prev)
    config = result.config
    return true
  }

  function collectGroupSubtreeIds(groupId, out = new Set()) {
    if (!groupId || out.has(groupId)) return out
    if (!groupLayouts[groupId]) return out
    out.add(groupId)
    const gcfg = groupLayouts[groupId]
    if (gcfg?.root) {
      const tabs = collectTabViewIds(gcfg)
      for (let i = 0; i < tabs.length; i++) {
        if (groupLayouts[tabs[i]]) collectGroupSubtreeIds(tabs[i], out)
      }
    }
    return out
  }

  function dropGroupLayouts(ids) {
    const victims = new Set()
    for (let i = 0; i < ids.length; i++) collectGroupSubtreeIds(ids[i], victims)
    let changed = false
    const next = { ...groupLayouts }
    for (const id of victims) {
      if (next[id]) {
        delete next[id]
        changed = true
      }
    }
    if (changed) groupLayouts = next
  }

  function handleCloseTab(viewId) {
    const prev = config.root
    const next = removeViewFromLayout(config, viewId)
    if (!next.root) return
    ensureTabGroupIds(next.root, prev)
    config = next
    dropGroupLayouts([viewId])
  }

  function handleClosePane(tabIds) {
    if (!tabIds || tabIds.length === 0) return
    stageApi?.captureBefore('pointer')
    const prev = config.root
    let next = config
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(next, tabIds[i])
      if (!res.root) return
      next = res
    }
    ensureTabGroupIds(next.root, prev)
    config = next
    dropGroupLayouts(tabIds)
  }

  // ── Group tabs (nested layout inside a Group view) ──
  function handleNewGroupTab(paneId, parentGroupId = null, directionHint = null) {
    const baseCfg = parentGroupId ? groupLayouts[parentGroupId] : config
    if (!baseCfg?.root) return
    const nextBase = cloneConfig(baseCfg)
    if (!nextBase.root) return
    const pane = findPaneById(nextBase.root, paneId)
    if (!pane) return
    let direction = directionHint
    if (direction !== 'horizontal' && direction !== 'vertical') {
      const solvedBase = computeLayoutRects(baseCfg.root, { width: 1024, height: 620 }, HORIZON_METRICS)
      const target = solvedBase.paneList.find((p) => p.id === paneId)
      direction = target && target.h > target.w ? 'vertical' : 'horizontal'
    }
    groupSeq += 1
    const gid = `g-${++seq}`
    const leftId = `v-${++seq}`
    const rightId = `v-${++seq}`
    viewTitles = {
      ...viewTitles,
      [gid]: 'Group',
      [leftId]: `sub-${groupSeq}.ts`,
      [rightId]: `notes-${groupSeq}.md`
    }
    viewIcons = { ...viewIcons, [gid]: 'layers', [leftId]: 'code', [rightId]: 'file' }
    const childLayout = {
      root: {
        direction,
        splitPoints: [0.5],
        views: [
          { id: `gp-${++seq}`, tabs: [leftId], activeTabIndex: 0 },
          { id: `gp-${++seq}`, tabs: [rightId], activeTabIndex: 0 }
        ]
      }
    }
    ensureTabGroupIds(childLayout.root)
    ensureTabGroupIds(nextBase.root, baseCfg.root)
    pane.tabs.push(gid)
    pane.activeTabIndex = pane.tabs.length - 1
    if (parentGroupId) {
      groupLayouts = { ...groupLayouts, [gid]: childLayout, [parentGroupId]: nextBase }
    } else {
      groupLayouts = { ...groupLayouts, [gid]: childLayout }
      config = nextBase
    }
  }

  function handleGroupSplitView(groupId, viewId, direction) {
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return false
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const next = cloneConfig(gcfg)
    const res = splitNewPaneInLayout(next, viewId, direction, newId, { maxDepth: 6 })
    if (!res.newViewId) return false
    ensureTabGroupIds(res.config.root, gcfg.root)
    groupLayouts = { ...groupLayouts, [groupId]: res.config }
    return true
  }

  function handleGroupConfigChange(groupId, nextConfig) {
    const prev = groupLayouts[groupId]
    groupLayouts = { ...groupLayouts, [groupId]: nextConfig }
    if (prev?.root) {
      const prevIds = collectTabViewIds(prev)
      const nextIds = new Set(collectTabViewIds(nextConfig))
      const removed = []
      for (let i = 0; i < prevIds.length; i++) {
        const id = prevIds[i]
        if (!nextIds.has(id) && groupLayouts[id]) removed.push(id)
      }
      if (removed.length > 0) dropGroupLayouts(removed)
    }
  }

  function handleGroupAllocateView(groupId, kind) {
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: kind === 'split' ? `Pane ${seq}` : `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    return newId
  }

  function removeGroupFromOwner(groupId) {
    if (config.root && findTabGroupForViewId(config.root, groupId)) {
      stageApi?.captureBefore('pointer')
      const prev = config.root
      const next = removeViewFromLayout(config, groupId)
      if (next.root) {
        ensureTabGroupIds(next.root, prev)
        config = next
      }
      return true
    }
    if (pinConfig.root && findTabGroupForViewId(pinConfig.root, groupId)) {
      const next = removeViewFromLayout(pinConfig, groupId)
      if (!next.root) {
        pinConfig = { root: null }
        pinOpen = false
      } else {
        ensureTabGroupIds(next.root, pinConfig.root)
        pinConfig = next
      }
      return true
    }
    // Nested group: remove the group tab from its parent group layout.
    for (const gid of Object.keys(groupLayouts)) {
      if (gid === groupId) continue
      const gcfg = groupLayouts[gid]
      if (!gcfg?.root || !findTabGroupForViewId(gcfg.root, groupId)) continue
      const next = removeViewFromLayout(gcfg, groupId)
      if (!next.root) {
        delete groupLayouts[gid]
        groupLayouts = { ...groupLayouts }
      } else {
        ensureTabGroupIds(next.root, gcfg.root)
        groupLayouts = { ...groupLayouts, [gid]: next }
      }
      return true
    }
    return false
  }

  function handleGroupClose(groupId) {
    const victims = [...collectGroupSubtreeIds(groupId)]
    removeGroupFromOwner(groupId)
    const next = { ...groupLayouts }
    for (let i = 0; i < victims.length; i++) delete next[victims[i]]
    delete next[groupId]
    groupLayouts = next
  }

  function insertTabsIntoConfig(cfg, targetPaneId, hoverKind, side, tabIndex, tabIds, activeTabId) {
    if (!cfg?.root) return false
    const dest = findPaneById(cfg.root, targetPaneId)
    if (!dest) return false
    const activeIdx = Math.max(0, tabIds.indexOf(activeTabId))
    if (hoverKind === 'edge' && side) {
      const splitDirection = side === 'left' || side === 'right' ? 'horizontal' : 'vertical'
      const isAfter = side === 'right' || side === 'bottom'
      const newPane = { tabs: [...tabIds], activeTabIndex: activeIdx }
      const parentMap = buildNodeParentMap(cfg.root)
      const parent = parentMap.get(dest)
      if (parent) {
        if (parent.parent.direction === splitDirection) {
          const idx = parent.index + (isAfter ? 1 : 0)
          parent.parent.views.splice(idx, 0, newPane)
          parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent))
        } else {
          parent.parent.views[parent.index] = {
            direction: splitDirection,
            views: isAfter ? [dest, newPane] : [newPane, dest],
            splitPoints: [0.5]
          }
        }
      } else {
        cfg.root = {
          direction: splitDirection,
          views: isAfter ? [dest, newPane] : [newPane, dest],
          splitPoints: [0.5]
        }
      }
      ensureTabGroupIds(cfg.root)
      return true
    }
    const rawInsert = hoverKind === 'tabbar' && tabIndex !== undefined && tabIndex !== null ? tabIndex : dest.tabs.length
    const insertAt = Math.max(0, Math.min(rawInsert, dest.tabs.length))
    dest.tabs.splice(insertAt, 0, ...tabIds)
    dest.activeTabIndex = insertAt + activeIdx
    ensureTabGroupIds(cfg.root)
    return true
  }

  function handleCrossBoundaryDrop(p) {
    if (!p || !p.tabIds || p.tabIds.length === 0) return
    const tabIds = [...p.tabIds]
    const activeTabId = p.activeTabId
    const activeIdx = Math.max(0, tabIds.indexOf(activeTabId))
    const sourceIsGroup = p.sourceKind === 'group'
    const targetIsGroup = p.targetKind === 'group'
    const sourceGroupId = p.sourceGroupId
    const targetGroupId = p.targetGroupId
    if (!sourceIsGroup && targetIsGroup) {
      for (let i = 0; i < tabIds.length; i++) if (groupLayouts[tabIds[i]]) return
    }

    // Same nested pane tabbar reorder.
    if (
      sourceIsGroup &&
      targetIsGroup &&
      sourceGroupId === targetGroupId &&
      p.sourcePaneId === p.targetPaneId &&
      p.hoverKind === 'tabbar'
    ) {
      const gcfg = groupLayouts[sourceGroupId]
      if (!gcfg?.root) return
      const next = cloneConfig(gcfg)
      const dest = findPaneById(next.root, p.targetPaneId)
      if (!dest) return
      const rawInsert = p.tabIndex !== undefined && p.tabIndex !== null ? p.tabIndex : dest.tabs.length
      let removedBefore = 0
      for (let i = 0; i < tabIds.length; i++) {
        const idx = dest.tabs.indexOf(tabIds[i])
        if (idx !== -1 && idx < rawInsert) removedBefore++
      }
      for (let i = dest.tabs.length - 1; i >= 0; i--) {
        if (tabIds.indexOf(dest.tabs[i]) !== -1) dest.tabs.splice(i, 1)
      }
      const insertAt = Math.max(0, Math.min(rawInsert - removedBefore, dest.tabs.length))
      dest.tabs.splice(insertAt, 0, ...tabIds)
      dest.activeTabIndex = insertAt + activeIdx
      ensureTabGroupIds(next.root, gcfg.root)
      groupLayouts = { ...groupLayouts, [sourceGroupId]: next }
      return
    }

    let nextGroups = { ...groupLayouts }
    let nextOuter = null
    let outerTouched = false
    const getOuter = () => {
      if (!nextOuter) nextOuter = cloneConfig(config)
      return nextOuter
    }

    // Remove from source.
    if (!sourceIsGroup) {
      const outer = getOuter()
      for (let i = 0; i < tabIds.length; i++) {
        if (!outer.root) return
        const res = removeViewFromLayout(outer, tabIds[i])
        if (!res.root) return
        nextOuter = res
      }
      outerTouched = true
    } else {
      const gcfg = nextGroups[sourceGroupId]
      if (!gcfg?.root) return
      let nextG = cloneConfig(gcfg)
      let emptied = false
      for (let i = 0; i < tabIds.length; i++) {
        const res = removeViewFromLayout(nextG, tabIds[i])
        if (!res.root) {
          emptied = true
          break
        }
        nextG = res
      }
      if (emptied) {
        delete nextGroups[sourceGroupId]
      } else {
        ensureTabGroupIds(nextG.root, gcfg.root)
        nextGroups[sourceGroupId] = nextG
      }
    }

    // Insert into target.
    if (!targetIsGroup) {
      const outer = getOuter()
      if (!outer.root) return
      if (!insertTabsIntoConfig(outer, p.targetPaneId, p.hoverKind, p.side, p.tabIndex, tabIds, activeTabId)) return
      outerTouched = true
    } else {
      const baseG = nextGroups[targetGroupId]
      if (!baseG?.root) return
      const nextT = cloneConfig(baseG)
      if (!insertTabsIntoConfig(nextT, p.targetPaneId, p.hoverKind, p.side, p.tabIndex, tabIds, activeTabId)) return
      ensureTabGroupIds(nextT.root, baseG.root)
      nextGroups[targetGroupId] = nextT
    }

    // Empty nested group closes its owning Group tab (outer or nested parent).
    if (sourceIsGroup && !nextGroups[sourceGroupId]) {
      const victims = [...collectGroupSubtreeIds(sourceGroupId)]
      for (let i = 0; i < victims.length; i++) delete nextGroups[victims[i]]
      let removed = false
      const outer = getOuter()
      if (outer.root && findTabGroupForViewId(outer.root, sourceGroupId)) {
        const res = removeViewFromLayout(outer, sourceGroupId)
        if (res.root) {
          ensureTabGroupIds(res.root, outer.root)
          nextOuter = res
        } else {
          return
        }
        removed = true
        outerTouched = true
      }
      if (!removed) {
        for (const gid of Object.keys(nextGroups)) {
          const gcfg = nextGroups[gid]
          if (!gcfg?.root || gid === sourceGroupId) continue
          if (!findTabGroupForViewId(gcfg.root, sourceGroupId)) continue
          const res = removeViewFromLayout(gcfg, sourceGroupId)
          if (!res.root) {
            delete nextGroups[gid]
          } else {
            ensureTabGroupIds(res.root, gcfg.root)
            nextGroups[gid] = res
          }
          removed = true
          break
        }
      }
      if (!removed) return
    }

    if (outerTouched && nextOuter?.root) {
      stageApi?.captureBefore('pointer')
      ensureTabGroupIds(nextOuter.root, config.root)
      config = nextOuter
    }
    groupLayouts = nextGroups
  }

  function handleUngroupTabs(paneId) {
    if (!config.root) return
    const solved = computeLayoutRects(config.root, { width: 1024, height: 620 }, HORIZON_METRICS)
    const pr = solved.paneList.find((p) => p.id === paneId)
    if (!pr || !pr.config || pr.config.tabs.length < 2) return
    const g = HORIZON_METRICS.gap
    const fitFor = (dir) =>
      Math.floor(
        ((dir === 'horizontal' ? pr.w : pr.h) + g) /
          ((dir === 'horizontal' ? HORIZON_METRICS.minPaneW : HORIZON_METRICS.minPaneH) + g)
      )
    let dir = pr.w >= pr.h ? 'horizontal' : 'vertical'
    let fit = fitFor(dir)
    if (fit < 2) {
      const alt = dir === 'horizontal' ? 'vertical' : 'horizontal'
      const altFit = fitFor(alt)
      if (altFit < 2) {
        stageApi?.triggerShake(paneId)
        return
      }
      dir = alt
      fit = altFit
    }
    const next = cloneConfig(config)
    const pane = findPaneById(next.root, paneId)
    if (!pane) return
    const tabsCopy = [...pane.tabs]
    const k = Math.min(tabsCopy.length, fit)
    const parentMap = buildNodeParentMap(next.root)
    const parent = parentMap.get(pane)
    const children = []
    const splitPoints = []
    for (let i = 0; i < k; i++) {
      const chunk = i === k - 1 ? tabsCopy.slice(i) : [tabsCopy[i]]
      if (i === 0) {
        pane.tabs = chunk
        pane.activeTabIndex = 0
        children.push(pane)
      } else {
        children.push({ tabs: chunk, activeTabIndex: 0 })
      }
      if (i < k - 1) splitPoints.push(Number(((i + 1) / k).toFixed(4)))
    }
    const newSplit = { direction: dir, views: children, splitPoints }
    if (parent) parent.parent.views[parent.index] = newSplit
    else next.root = newSplit
    ensureTabGroupIds(next.root, config.root)
    stageApi?.captureBefore('pointer')
    config = next
  }

  function handleGroupPinView(groupId, paneId, viewId) {
    const gc = groupLayouts[groupId]
    if (!gc?.root || !viewId) return
    const nextGroup = removeViewFromLayout(gc, viewId)
    if (!nextGroup.root) {
      handleGroupClose(groupId)
    } else {
      ensureTabGroupIds(nextGroup.root, gc.root)
      groupLayouts = { ...groupLayouts, [groupId]: nextGroup }
    }
    const wasOpen = pinOpen
    if (!wasOpen && pinMode === 'dock') stageApi?.captureBefore('pointer')
    ensurePinConfig()
    const nextPin = cloneConfig(pinConfig)
    const grp = findFirstTabGroup(nextPin.root)
    grp.tabs.push(viewId)
    grp.activeTabIndex = grp.tabs.length - 1
    pinConfig = nextPin
    if (!wasOpen) {
      pinOpen = true
      pinRect = pinTargetRect(pinMode)
    }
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
    config = makeDeskConfig(activeDesk)
    viewTitles = startOverflow ? { ...INITIAL_TITLES, ...OVERFLOW_TITLES } : { ...INITIAL_TITLES }
    viewIcons = startOverflow ? { ...INITIAL_ICONS, ...OVERFLOW_ICONS } : { ...INITIAL_ICONS }
  }
</script>

<!-- L0 root pane: darkest surface / wallpaper bed, full-bleed, no radius/border; wraps status bar + L1 workspace card -->
<box
  {@attach attachRoot}
  objectName="horizon-root"
  class={`relative flex flex-col w-full h-full p-[6px] gap-[6px] bg-[${HL.layer0}] overflow-hidden`}>
  {#if isGlass}
    <image
      objectName="wallpaper"
      src={WALLPAPER_SRC}
      x={0}
      y={0}
      width={rootSize.width}
      height={rootSize.height}
      class="absolute object-cover pointer-events-none" />
  {/if}

  <box objectName="status-bar" class="relative flex flex-row items-center gap-1 min-h-[28px] shrink-0 min-w-0">
    <button
      objectName="btn-sidebar-left"
      aria-label="Toggle navigator sidebar"
      class={`${cornerBtnClass} ${leftOpen ? 'border-[#5ab6f8]/50 bg-[#464341]' : ''}`}
      onclick={() => toggleSidebar('left')}>
      <icon name="panel-left" class={`w-3 h-3 ${leftOpen ? 'text-[#5ab6f8]' : 'text-[#9a918a]'}`} />
    </button>
    <box class="flex flex-row items-center gap-1 h-7 shrink-0 min-w-0">
      {#each [0, 1, 2, 3, 4] as di (di)}
        {@const activeWs = activeDesk === di}
        {@const wsCollapsed = collapseInactiveTabs && !activeWs}
        <button
          objectName={`ws-btn-${di + 1}`}
          aria-pressed={activeWs}
          class={`group flex flex-row items-center h-7 shrink-0 rounded border ${wsCollapsed ? 'justify-center gap-0 px-[7px] w-7' : 'gap-[5px] px-2'} ${activeWs ? `border-[#5e5854]/65 bg-[${isGlass ? HL_GLASS.tabActiveBg : HL.tabActiveBg}]` : `bg-transparent border-[${isGlass ? HL_GLASS.borderSubtle : '#5e5854'}] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[#3c3937] hover:border-[#5e5854]/65'}`}`}
          onclick={() => switchDesk(di)}>
          <icon name={DESK_ICONS[di]} class="w-3 h-3 shrink-0 text-[#5ab6f8]" />
          {#if !wsCollapsed}
            <text class={`text-[11px] font-medium ${activeWs ? 'text-[#ece7e2]' : 'text-[#9a918a] group-hover:text-[#ece7e2]'}`}>{di + 1}</text>
          {/if}
        </button>
      {/each}
    </box>
    <box class="flex-1 min-w-0 h-7" />
    <button
      objectName="btn-settings"
      aria-label="Settings"
      class={`${cornerBtnClass} ${settingsOpen ? 'border-[#5ab6f8]/50 bg-[#464341]' : ''}`}
      onclick={() => { settingsOpen = !settingsOpen }}>
      <icon name="settings" class={`w-3 h-3 ${settingsOpen ? 'text-[#5ab6f8]' : 'text-[#9a918a]'}`} />
    </button>
    <button
      objectName="btn-sidebar-right"
      aria-label="Toggle inspector sidebar"
      class={`${cornerBtnClass} ${rightOpen ? 'border-[#5ab6f8]/50 bg-[#464341]' : ''}`}
      onclick={() => toggleSidebar('right')}>
      <icon name="panel-right" class={`w-3 h-3 ${rightOpen ? 'text-[#5ab6f8]' : 'text-[#9a918a]'}`} />
    </button>
  </box>

  <!-- Middle shell row: [Navigator sidebar] [L1 workspace card] [Inspector sidebar] -->
  <box class="relative flex flex-row flex-1 min-h-0 min-w-0 w-full">
    {#if leftW > 0.5}
      <box
        objectName="sidebar-left"
        width={leftW}
        class={`shrink-0 h-full flex flex-col rounded-[16px] overflow-hidden ${sidebarLook} ${leftOpen ? 'mr-[6px]' : ''}`}>
        <box class="flex flex-col w-[220px] h-full overflow-hidden">
          <box class="flex flex-row items-center justify-between gap-2 px-3 h-9 shrink-0">
            <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Navigator</text>
            <text class="text-[10px] text-[#9a918a]">{`${summary.count} panes`}</text>
          </box>
          <scroll class="flex flex-col flex-1 min-h-0 gap-2 px-2 pb-2 scrollbar-none">
            {#each paneGroups as group, gi (group.id)}
              <box class="flex flex-col gap-1">
                <box class="flex flex-row items-center justify-between px-1 h-5 shrink-0">
                  <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">{`Pane ${gi + 1}`}</text>
                  <text class="text-[10px] text-[#9a918a]">{`${group.tabs.length}`}</text>
                </box>
                {#each group.tabs as vid (vid)}
                  {@const navActive = group.activeId === vid}
                  <button
                    objectName={`nav-view-${vid}`}
                    class={`flex flex-row items-center gap-2 w-full h-7 px-[6px] rounded shrink-0 border ${navActive ? `border-[${isGlass ? HL_GLASS.borderHover : '#5e5854'}] bg-[${isGlass ? HL_GLASS.tabActiveBg : HL.tabActiveBg}]` : `border-transparent ${sideHoverLook}`}`}
                    onclick={() => activateViewFromNav(vid)}>
                    <icon name={viewIcons[vid] ?? 'file'} class="w-3 h-3 shrink-0 text-[#5ab6f8]" />
                    <text class={`text-xs truncate ${navActive ? 'text-[#ece7e2] font-medium' : 'text-[#9a918a]'}`}>{viewTitles[vid] ?? vid}</text>
                  </button>
                {/each}
              </box>
            {/each}
          </scroll>
        </box>
      </box>
    {/if}

  <!-- L1 workspace card: radius = base 4 + 2*pad 6 = 16, 1px border, holds the flat stage -->
  <box
    {@attach attachWorkspace}
    objectName="workspace-card"
    class={isGlass
      ? 'relative flex flex-col flex-1 min-h-0 min-w-0 rounded-[16px] border border-transparent overflow-hidden'
      : `relative flex flex-col flex-1 min-h-0 min-w-0 rounded-[16px] border border-[#5e5854]/45 bg-[${HL.layer1}] overflow-hidden`}>
    {#if isGlass}
      <!-- Frosted backdrop: blurred, saturated Mountain Dusk aligned with the sharp L0 bed -->
      <image
        objectName="wallpaper-blur"
        src={WALLPAPER_SRC}
        x={-wsRect.x}
        y={-wsRect.y}
        width={rootSize.width}
        height={rootSize.height}
        class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
      <box
        objectName="workspace-glass-tint"
        class={`absolute pointer-events-none bg-[${HL_GLASS.layer1}]`}
        x={0}
        y={0}
        width={wsRect.w}
        height={wsRect.h} />
      <box
        objectName="workspace-glass-border"
        class={`absolute pointer-events-none rounded-[16px] border border-[${HL_GLASS.borderLayer1}]`}
        x={0}
        y={0}
        width={wsRect.w}
        height={wsRect.h} />
    {/if}
    <Stage
      bind:config
      motion={motionTier}
      {material}
      {rim}
      {collapseInactiveTabs}
      rightInset={pinDockInset}
      {viewValues}
      {viewTitles}
      {viewIcons}
      benchMode={args.includes('--bench')}
      onStageReady={(api) => { stageApi = api }}
      onValueChange={setValue}
      onSplitPane={handleSplitPane}
      onAddTab={handleAddTab}
      onCloseTab={handleCloseTab}
      onClosePane={handleClosePane}
      onPinActiveTab={handlePinActiveTab}
      {groupLayouts}
      onNewGroupTab={handleNewGroupTab}
      onGroupConfigChange={handleGroupConfigChange}
      onGroupAllocateView={handleGroupAllocateView}
      onGroupClose={handleGroupClose}
      onGroupPinView={handleGroupPinView}
      onGroupSplitView={handleGroupSplitView}
      onCrossBoundaryDrop={handleCrossBoundaryDrop}
      onUngroupTabs={handleUngroupTabs} />

    <!-- Pin overlay: scrim (modal) + chassis hosting a full nested layout stage -->
    <box
      objectName="pin-scrim"
      class={`absolute inset-0 z-20 bg-black/50 transition-opacity duration-150 ${pinOpen && pinMode === 'modal' ? '' : 'pointer-events-none opacity-0'}`}
      onpointerdown={() => { if (pinOpen && pinMode === 'modal') togglePinOpen() }} />
    {#if pinOpen}
      <box
        objectName="pin-chassis"
        x={pinRect.x}
        y={pinRect.y}
        width={pinRect.w}
        height={pinRect.h}
        class={`absolute z-30 flex flex-col rounded-[10px] ${pinMode === 'modal' ? 'shadow-xl' : ''} ${isGlass ? (pinMode === 'modal' ? 'bg-[#141313]/90' : 'bg-[#141313]/72') : ''}`}>
        <Stage
          bind:config={pinConfig}
          motion={motionTier}
          {material}
          {rim}
          isPinOverlay={true}
          {pinMode}
          outerPadding={0}
          {viewValues}
          {viewTitles}
          {viewIcons}
          onValueChange={setValue}
          onSplitPane={handlePinSplitPane}
          onAddTab={handlePinAddTab}
          onCloseTab={handlePinCloseTab}
          onClosePane={handlePinClosePane}
          onTogglePinMode={togglePinMode}
          onUnpinActive={handleUnpinActiveTab}
          {groupLayouts}
          onGroupConfigChange={handleGroupConfigChange}
          onGroupAllocateView={handleGroupAllocateView}
          onGroupClose={handleGroupClose}
          onGroupPinView={handleGroupPinView}
          onGroupSplitView={handleGroupSplitView} />
        {#if pinMode === 'dock'}
          <box
            objectName="pin-resizer-left"
            x={-6}
            y={0}
            width={10}
            height={Math.max(0, pinRect.h)}
            class="group absolute z-40 flex items-center justify-center cursor-col-resize"
            onpointerdown={onPinResizeDown}
            onpointermove={onPinResizeMove}
            onpointerup={onPinResizeUp}
            onpointercancel={onPinResizeUp}>
            <box class={`w-0.5 h-8 rounded-full bg-[#5ab6f8] transition-opacity duration-100 ${pinResize ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
          </box>
        {/if}
      </box>
    {/if}

    <!-- Single settings dropdown (all appearance / motion / stage controls) -->
    {#if settingsOpen}
      <box
        objectName="settings-catcher"
        class="absolute inset-0 z-30"
        onpointerdown={() => { settingsOpen = false }} />
      <box
        objectName="settings-dropdown"
        class={`absolute z-40 top-2 right-2 w-[300px] flex flex-col gap-2.5 p-2.5 rounded-lg border shadow-xl ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[#1f1d1c]/95` : 'border-[#5e5854]/65 bg-[#1f1d1c]'}`}>
        <box class="flex flex-col gap-1.5">
          <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Layout</text>
          <box class="flex flex-row flex-wrap items-center gap-1">
            <button class={statusBtnClass} objectName="btn-pin-toggle" onclick={togglePinOpen}><text class={STATUS_BTN_LABEL}>{`Pinned${pinTabCount > 0 ? ` ${pinTabCount}` : ''}`}</text></button>
            <button class={statusBtnClass} objectName="btn-split-root" onclick={splitRoot}><text class={STATUS_BTN_LABEL}>Split Root</text></button>
            <button class={statusBtnClass} objectName="btn-move-pane" onclick={moveMainPane}><text class={STATUS_BTN_LABEL}>Move Main</text></button>
            <button class={statusBtnClass} objectName="btn-close-neighbor" onclick={closeNeighbor}><text class={STATUS_BTN_LABEL}>Close Bot</text></button>
            <button class={statusBtnClass} objectName="btn-7-panes" onclick={loadSeven}><text class={STATUS_BTN_LABEL}>7 Panes</text></button>
            <button class={statusBtnClass} objectName="btn-reset" onclick={reset}><text class={STATUS_BTN_LABEL}>Reset</text></button>
          </box>
        </box>
        <box class="flex flex-col gap-1.5">
          <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Motion</text>
          <box class="flex flex-row flex-wrap items-center gap-1">
            <button class={statusBtnClass} objectName="btn-motion-tier" onclick={cycleMotion}><text class={STATUS_BTN_LABEL}>{`Motion: ${motionTier}`}</text></button>
          </box>
        </box>
        <box class="flex flex-col gap-1.5">
          <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Tabs</text>
          <box class="flex flex-row flex-wrap items-center gap-1">
            <button class={statusBtnClass} objectName="btn-collapse-tabs" onclick={() => { collapseInactiveTabs = !collapseInactiveTabs }}><text class={STATUS_BTN_LABEL}>{`Collapse inactive: ${collapseInactiveTabs ? 'On' : 'Off'}`}</text></button>
          </box>
        </box>
        <box class="flex flex-col gap-1.5">
          <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Look</text>
          <box class="flex flex-row flex-wrap items-center gap-1">
            <button class={statusBtnClass} objectName="btn-material" onclick={cycleMaterial}><text class={STATUS_BTN_LABEL}>{`Look: ${isGlass ? 'Glass' : 'Solid'}`}</text></button>
            <button class={statusBtnClass} objectName="btn-rim" onclick={cycleRim}><text class={STATUS_BTN_LABEL}>{`Rim: ${rim === 'lit' ? 'Lit' : 'Hairline'}`}</text></button>
          </box>
        </box>
      </box>
    {/if}
  </box>

  {#if rightW > 0.5}
    <box
      objectName="sidebar-right"
      width={rightW}
      class={`shrink-0 h-full flex flex-col rounded-[16px] overflow-hidden ${sidebarLook} ${rightOpen ? 'ml-[6px]' : ''}`}>
      <box class="flex flex-col w-[240px] h-full overflow-hidden">
        <box class="flex flex-row items-center justify-between gap-2 px-3 h-9 shrink-0">
          <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Inspector</text>
          <text class="text-[10px] text-[#9a918a]">{`${pinTabCount} pinned`}</text>
        </box>
        <scroll class="flex flex-col flex-1 min-h-0 gap-4 px-3 pb-3 scrollbar-none">
          <box class="flex flex-col gap-1">
            <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Stage</text>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Panes</text>
              <text class="text-[11px] text-[#ece7e2]">{summary.count}</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Tabs</text>
              <text class="text-[11px] text-[#ece7e2]">{summary.tabs}</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Root split</text>
              <text class="text-[11px] text-[#ece7e2]">{summary.rootRatio}</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Pinned</text>
              <text class="text-[11px] text-[#ece7e2]">{pinTabCount}</text>
            </box>
          </box>

          <box class="flex flex-col gap-1">
            <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Settings</text>
            <text class="text-[11px] px-1 text-[#9a918a]">Appearance, motion and stage actions live in the ⚙ dropdown.</text>
          </box>

          <box class="flex flex-col gap-1">
            <text class="text-[10px] font-semibold uppercase tracking-wide text-[#9a918a]">Shortcuts</text>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Switch tabs</text>
              <text class="text-[10px] font-mono text-[#ece7e2]">⌘,  ⌘.</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Reorder tab</text>
              <text class="text-[10px] font-mono text-[#ece7e2]">⌥,  ⌥.</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Pin dialog</text>
              <text class="text-[10px] font-mono text-[#ece7e2]">⌘/</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Dock / float</text>
              <text class="text-[10px] font-mono text-[#ece7e2]">⌥P</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Pin active tab</text>
              <text class="text-[10px] font-mono text-[#ece7e2]">⌥⇧P</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[#9a918a]">Split pane</text>
              <text class="text-[10px] font-mono text-[#ece7e2]">⌥←↑↓→</text>
            </box>
          </box>
        </scroll>
      </box>
    </box>
  {/if}
  </box>

  <!-- Compact telemetry strip on L0 -->
  <box objectName="telemetry-bar" class="relative flex flex-row items-center justify-between gap-3 h-[18px] shrink-0 px-1 min-w-0">
    <box class="flex flex-row items-center gap-3 min-w-0">
      <text class="text-[11px] text-[#9a918a]">{`Leaf views: ${summary.tabs} · Max mount: 1`}</text>
      <text class="text-[11px] text-[#9a918a]" objectName="pane-count">{`${summary.count} panes`}</text>
      <text class="text-[11px] text-[#9a918a]" objectName="tab-count">{`${summary.tabs} tabs`}</text>
      <text class="text-[11px] text-[#9a918a]" objectName="root-split-ratio">{`${summary.rootRatio}`}</text>
    </box>
    <box class="flex flex-row items-center gap-3 shrink-0">
      <text class="text-[11px] text-[#9a918a]">⌘, ⌘. tabs · ⌥, ⌥. reorder · ⌘/ pin · ←/→ tabs · ⌥Arrows split</text>
    </box>
  </box>
</box>
