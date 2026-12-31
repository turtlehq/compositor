<script>
  import { untrack } from 'svelte'
  import {
    focus,
    getActiveNode,
    getRect,
    onMoved,
    onViewportResize,
    onWheelOver,
    onWindowKeyDown,
    pointOf,
    releasePointerCapture,
    setPointerCapture,
    getSystemTheme,
    getTheme,
    onThemeChange,
    setTheme,
    getTitlebarOverlay,
    startWindowDrag,
    toggleWindowZoom
  } from '#platform'
  import {
    buildNodeParentMap,
    cloneConfig,
    collectTabViewIds,
    computeLayoutRects,
    ensureTabGroupIds,
    findFirstTabGroup,
    findTabGroupForViewId,
    isMaximizedForView,
    isPaneGrouped,
    leavePaneGroup,
    paneMidpoint,
    togglePaneGrouping,
    removeViewFromLayout,
    resolveEffectiveMotion,
    splitNewPaneInLayout,
    toggleMaximizedView
  } from '../../src/vendor/horizon-core.js'
  import {
    computeTabFlipDeltas
  } from '../../src/vendor/formula-motion.js'
  import {
    easeLayout,
    formulaSheetRevision,
    resetFormulas,
    sampleNamedCurve,
    setFormula,
    subscribeFormulaSheet
  } from './formula-sheet.js'
  import { installHorizonFormulaDevtools } from '#horizon-formula-devtools'
  import Stage from './Stage.svelte'
  import SettingsDialog from './SettingsDialog.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import WorkspaceSnapshot from './WorkspaceSnapshot.svelte'
  import { slideFrame, slidePlan } from './workspace-motion.js'
  import {
    resolveTabMotion,
    tabEnterFrame,
    tabFlipFrame,
    TAB_ENTER_OFFSET_PX,
    TAB_ENTER_SCALE,
    TAB_FLIP_THRESHOLD_PX,
    TAB_PILL_FOLLOW_GRACE_MS
  } from './tab-motion.js'
  import { pinTargetRect as pinMorphTargetRect, samplePinMorph } from './pin-morph.js'
  import GlassPlate from './GlassPlate.svelte'
  import { Input } from '../../src/ui/index.js'
  import { onMotionChange, prefersReducedMotion } from '../../src/theme/motion.js'
  import { tick as hapticTick } from '../../src/haptics.js'
  import { shortcutKey } from './key-chords.js'
  import { insertPaneAtGutter } from './insert-affordance.js'
  import { loadExtraSettings, saveExtraSettings } from './settings-extra.js'
  import { AGENT_CONVERSATIONS, AGENT_LENS, LENSES, lensById } from './lenses.js'
  import {
    applyHorizonPalette,
    applyHorizonCssVars,
    sanitizeCssVars,
    horizonDuskPalette,
    paletteFromSystem,
    turtlePalette,
    wallpaperSource,
    HL,
    HL_GLASS,
    HORIZON_METRICS,
    TURTLE_MARK_SRC
  } from './palette.js'

  let { clock = null } = $props()

  // Optional virtual clock (deterministic keyframe capture); browser/Qt default to real time.
  const nowMs = () => (clock && typeof clock.now === 'function' ? clock.now() : Date.now())
  const requestFrame = (cb) =>
    clock && typeof clock.requestAnimationFrame === 'function'
      ? clock.requestAnimationFrame(cb)
      : requestAnimationFrame(cb)
  const cancelFrame = (id) =>
    clock && typeof clock.cancelAnimationFrame === 'function'
      ? clock.cancelAnimationFrame(id)
      : cancelAnimationFrame(id)
  const clockSetTimeout = (fn, ms) =>
    clock && typeof clock.setTimeout === 'function' ? clock.setTimeout(fn, ms) : setTimeout(fn, ms)
  const clockClearTimeout = (id) =>
    clock && typeof clock.clearTimeout === 'function' ? clock.clearTimeout(id) : clearTimeout(id)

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

  const INITIAL_FAVICONS = {
    'v-main': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAGUlEQVR42mP436DwnxLMMGrAqAGjBgwXAwBzz54fnpDAEAAAAABJRU5ErkJggg=='
  }

  // App-owned window toolbar descriptors (ADR 0048, 2026-12-30 ruling).
  // Views listed here opt in to a strip directly under their pane's tab strip;
  // unlisted views (terminals, logs, new tabs) decline and keep the full well.
  const VIEW_TOOLBARS = {
    'v-main': {
      label: 'Editor toolbar',
      controls: [{ id: 'find', icon: 'search', label: 'Find in file' }],
      field: { icon: 'code', text: 'main.svelte' },
      status: 'Saved'
    },
    'v-top': {
      label: 'Browser toolbar',
      controls: [
        { id: 'back', icon: 'arrow-left', label: 'Back' },
        { id: 'forward', icon: 'arrow-right', label: 'Forward' },
        { id: 'reload', icon: 'refresh-cw', label: 'Reload' }
      ],
      field: { icon: 'globe', text: 'https://localhost:4173/preview' },
      status: 'Live'
    },
    v5: {
      label: 'Browser toolbar',
      controls: [
        { id: 'back', icon: 'arrow-left', label: 'Back' },
        { id: 'forward', icon: 'arrow-right', label: 'Forward' },
        { id: 'reload', icon: 'refresh-cw', label: 'Reload' }
      ],
      field: { icon: 'globe', text: 'https://turtleos.local/docs' },
      status: 'Live'
    },
    'd5-preview': {
      label: 'Browser toolbar',
      controls: [
        { id: 'back', icon: 'arrow-left', label: 'Back' },
        { id: 'forward', icon: 'arrow-right', label: 'Forward' },
        { id: 'reload', icon: 'refresh-cw', label: 'Reload' }
      ],
      field: { icon: 'globe', text: 'https://localhost:4173/d5' },
      status: 'Live'
    }
  }

  // App-owned per-pane sidebar descriptors. A view opts in per side; Stage
  // renders toggle buttons in the pane toolbar and cards beside the content
  // with a 6px gap. Absent views get no toggles and no sidebar cards.
  const VIEW_SIDEBARS = {
    'v-main': {
      left: {
        label: 'Explorer',
        icon: 'panel-left',
        width: 176,
        defaultOpen: false,
        items: [
          { id: 'files', label: 'Files', icon: 'file', active: true },
          { id: 'search', label: 'Search', icon: 'search' }
        ]
      },
      right: {
        label: 'Outline',
        icon: 'panel-right',
        width: 164,
        defaultOpen: false,
        items: [
          { id: 'symbols', label: 'Symbols', icon: 'code', active: true },
          { id: 'problems', label: 'Problems', icon: 'alert-triangle' }
        ]
      }
    },
    'v-top': {
      right: {
        label: 'Page info',
        icon: 'panel-right',
        width: 176,
        defaultOpen: false,
        items: [
          { id: 'overview', label: 'Overview', icon: 'info', active: true },
          { id: 'console', label: 'Console', icon: 'terminal' }
        ]
      }
    },
    'v-notes': {
      left: {
        label: 'Pages',
        icon: 'panel-left',
        width: 168,
        defaultOpen: false,
        items: [
          { id: 'daily', label: 'Daily note', icon: 'file', active: true },
          { id: 'ideas', label: 'Ideas', icon: 'file' }
        ]
      }
    }
  }

  // Default material/backdrop: glass over solid black (WALLPAPER_SRC in tokens.js).
  // Panes use the hairline rim by default; the lit highlight ring is opt-in from
  // the status bar / Settings > Look.

  // Sidebar widths
  const LEFT_SIDEBAR_W = 220
  const RIGHT_SIDEBAR_W = 240
  const SIDEBAR_GUTTER = 6
  const SIDEBAR_MIN_W = 180
  const SIDEBAR_MAX_W = 560
  const RAIL_FRAME_W = 46
  const ROOT_PAD = 6
  const AGENT_RIGHT_SLOT_TOP = ROOT_PAD + 24 + SIDEBAR_GUTTER

  // Status-bar mini-card control (mockup .ctrl-btn): 28px tall, radius 4, subtle plate.
  const STATUS_BTN_LABEL =
    'text-[11px] font-medium text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'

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
  const startSettings = args.includes('--settings')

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
  const generatedDeskTitles = (index) => {
    const n = index + 1
    return { [`w${n}-editor`]: 'Editor', [`w${n}-preview`]: 'Preview' }
  }
  const generatedDeskIcons = (index) => {
    const n = index + 1
    return { [`w${n}-editor`]: 'code', [`w${n}-preview`]: 'circle' }
  }
  const WS_ICON_CHOICES = [
    'layers',
    'file',
    'terminal',
    'folder',
    'code',
    'pin',
    'sliders',
    'square',
    'circle',
    'info',
    'alert-triangle',
    'maximize'
  ]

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
    if (index === 4) {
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
    const n = index + 1
    return {
      root: {
        direction: 'horizontal',
        splitPoints: [0.5],
        views: [
          { id: `w${n}-p1`, tabs: [`w${n}-editor`], activeTabIndex: 0 },
          { id: `w${n}-p2`, tabs: [`w${n}-preview`], activeTabIndex: 0 }
        ]
      }
    }
  }

  let seq = 100
  let desks = $state(Array.from({ length: DESK_COUNT }, (_, i) => makeDeskConfig(i)))
  let activeDesk = $state(0)
  let config = $state(makeDeskConfig(0))
  let viewTitles = $state(startOverflow ? { ...INITIAL_TITLES, ...OVERFLOW_TITLES } : { ...INITIAL_TITLES })
  let viewIcons = $state(startOverflow ? { ...INITIAL_ICONS, ...OVERFLOW_ICONS } : { ...INITIAL_ICONS })
  let viewFavicons = $state({ ...INITIAL_FAVICONS })
  let motionTier = $state('full')
  const bootExtra = loadExtraSettings()
  let themePresetId = $state(['turtle', 'darkmatter', 'system'].includes(bootExtra.themePresetId) ? bootExtra.themePresetId : 'turtle')
  let cssVarOverrides = $state.raw(sanitizeCssVars(bootExtra.cssVars))
  let wallpaperId = $state(bootExtra.wallpaperId ?? 'black')
  let toolbarH = $state(bootExtra.toolbarH)
  let hideTabBar = $state(Boolean(bootExtra.hideTabBar))
  let hideToolbar = $state(Boolean(bootExtra.hideToolbar))
  let hideStats = $state(Boolean(bootExtra.hideStats))
  let wallpaperSrc = $state(wallpaperSource(wallpaperId, null))

  function refreshThemePalette() {
    if (themePresetId === 'darkmatter') {
      applyHorizonPalette(horizonDuskPalette())
    } else if (themePresetId === 'turtle') {
      const current = getTheme()
      applyHorizonPalette(turtlePalette(current.scheme))
    } else {
      const current = getTheme()
      applyHorizonPalette(paletteFromSystem(current.scheme, current.colors))
    }
    applyHorizonCssVars(cssVarOverrides)
  }

  function refreshWallpaper() {
    wallpaperSrc = wallpaperSource(wallpaperId, getSystemTheme().background || null)
  }

  setTheme({ system: true })
  refreshThemePalette()
  refreshWallpaper()
  onThemeChange(() => {
    refreshThemePalette()
    refreshWallpaper()
  })
  let motionOptions = $state({
    tabGeometryMs: bootExtra.tabGeometryMs,
    tabCurve: bootExtra.tabCurve,
    slideCurve: bootExtra.slideCurve,
    hoverMs: bootExtra.hoverMs
  })
  function handleExtraChange(next) {
    if (!next) return
    motionOptions = {
      tabGeometryMs: next.tabGeometryMs,
      tabCurve: next.tabCurve,
      slideCurve: next.slideCurve,
      hoverMs: next.hoverMs
    }
    if (Number.isFinite(Number(next.toolbarH))) toolbarH = Number(next.toolbarH)
    hideTabBar = Boolean(next.hideTabBar)
    hideToolbar = Boolean(next.hideToolbar)
    hideStats = Boolean(next.hideStats)
    const nextPreset = ['turtle', 'darkmatter', 'system'].includes(next.themePresetId) ? next.themePresetId : 'turtle'
    let paletteDirty = false
    if (nextPreset !== themePresetId) {
      themePresetId = nextPreset
      paletteDirty = true
    }
    const nextCssVars = sanitizeCssVars(next.cssVars)
    if (JSON.stringify(nextCssVars) !== JSON.stringify(cssVarOverrides)) {
      cssVarOverrides = nextCssVars
      paletteDirty = true
    }
    if (paletteDirty) refreshThemePalette()
    if (next.wallpaperId && next.wallpaperId !== wallpaperId) {
      wallpaperId = next.wallpaperId
      refreshWallpaper()
    }
    if (Number.isFinite(Number(next.leftSidebarWidth))) {
      const w = clampSidebarWidth(next.leftSidebarWidth, leftPanelW)
      if (w !== leftPanelW) {
        leftPanelW = w
        if (leftOpen) leftW = w + SIDEBAR_GUTTER
      }
    }
    if (Number.isFinite(Number(next.rightSidebarWidth))) {
      const w = clampSidebarWidth(next.rightSidebarWidth, rightPanelW)
      if (w !== rightPanelW) {
        rightPanelW = w
        if (rightOpen) rightW = w + SIDEBAR_GUTTER
      }
    }
  }
  let material = $state('glass')
  let rim = $state('hairline')
  let collapseInactiveTabs = $state(!startOverflow)
  let collapseAllTabs = $state(false)
  let settingsOpen = $state(startSettings)
  let settingsSize = $state({ width: 960, height: 680 })
  // Pending multi-tab pane close awaiting confirmation: { count, apply }.
  let pendingPaneClose = $state(null)

  function requestClosePane(tabIds, apply) {
    if (!tabIds || tabIds.length === 0) return
    if (tabIds.length <= 1) {
      apply()
      return
    }
    pendingPaneClose = { count: tabIds.length, apply }
  }
  let contextMenu = $state(null)
  let deskIcons = $state([...DESK_ICONS])
  let deskNames = $state(['Workspace 1', 'Workspace 2', 'Workspace 3', 'Workspace 4', 'Workspace 5'])
  let wsRenaming = $state(null)
  let wsRenameDraft = $state('')
  let wsRenameInputEl = $state(null)
  const wsButtonNodes = new Map()
  const sidebarToggleNodes = { left: null, right: null }
  const sidebarNodes = { left: null, right: null }
  const sidebarMeasures = { left: null, right: null }
  let navSearch = $state('')
  let activeLens = $state('workbench')
  let customLenses = $state([])
  let customLensSeq = 0
  const lenses = $derived([...LENSES, ...customLenses])
  const railLenses = $derived([AGENT_LENS, ...lenses])
  const activeLensDef = $derived(lensById(activeLens, lenses))
  let navCollapsed = $state(new Set())
  let navSelectedId = $state('v-main')
  // Keyboard focus reveals the row actions that hover reveals with the pointer.
  let navRevealId = $state(null)
  let navDrag = $state(null)
  let skipNextNavClick = false
  const clampSidebarWidth = (value, fallback) => {
    const n = Number(value)
    if (!Number.isFinite(n)) return fallback
    return Math.max(SIDEBAR_MIN_W, Math.min(SIDEBAR_MAX_W, Math.round(n)))
  }
  let leftPanelW = $state(clampSidebarWidth(bootExtra.leftSidebarWidth, LEFT_SIDEBAR_W))
  let rightPanelW = $state(clampSidebarWidth(bootExtra.rightSidebarWidth, RIGHT_SIDEBAR_W))
  let leftOpen = $state(startSidebars)
  let rightOpen = $state(startSidebars)
  let leftW = $state(startSidebars ? leftPanelW + SIDEBAR_GUTTER : 0)
  let rightW = $state(startSidebars ? rightPanelW + SIDEBAR_GUTTER : 0)
  let sidebarResize = $state(null)
  const sidebarAnims = { left: 0, right: 0 }
  let stageApi = null
  let pinStageApi = null
  let systemReduced = $state(prefersReducedMotion())
  const effectiveMotion = $derived(resolveEffectiveMotion(motionTier, systemReduced))
  const effectiveHoverMs = $derived(effectiveMotion === 'full' ? motionOptions.hoverMs : 0)
  // Workspace tab-row motion follows the resolved content-slide duration/curve.
  let formulaRev = $state(formulaSheetRevision())
  const tabMotion = $derived.by(() => {
    formulaRev
    return resolveTabMotion(effectiveMotion, motionOptions, { curveName: motionOptions.tabCurve })
  })
  const formulaProbeSnappy = $derived.by(() => {
    formulaRev
    return sampleNamedCurve('snappy', 0.5)
  })
  const structuralSnap = $derived(effectiveMotion !== 'full' || systemReduced)

  // Bottom-center debug stats.
  let fpsStats = $state({ fps: 0, frameMs: 0 })

  // Workspace switch transition: continuous strip x-slide with ease-out-circ.
  // Offsets are in workspace-area widths; incomingX/outgoingX convert to px.
  let wsOutgoing = $state(null)
  let wsIncomingX = $state(0)
  let wsOutgoingX = $state(0)
  let wsAnimRaf = 0

  // Lens switch transition: vertical slide in the main lens area.
  let lensOutgoing = $state(null)
  let lensIncomingY = $state(0)
  let lensOutgoingY = $state(0)
  let lensAnimRaf = 0
  let lensWheelAccum = 0
  let lensWheelAt = 0
  let lensWheelTimer = 0

  // Workspace tab motion mirrors Stage's window tabs: FLIP siblings, spring pill,
  // and a short pop-in for new workspaces.
  let wsStripNode = null
  let wsLastRects = new Map()
  let wsSkipFlipOnce = false
  let wsSyncTimer = 0
  let wsFlipRaf = 0
  let wsPillRaf = 0
  let wsPillRect = $state(null)
  let wsFlipDx = $state(new Map())
  let wsEnterRaf = 0
  let wsEntering = $state(new Map())
  let wsPillFollowUntil = 0

  // Persistent pinned overlay (modal ↔ dock) with its own full layout stage.
  let pinOpen = $state(false)
  let pinMode = $state('modal')
  let pinDockWidth = $state(380)
  let pinRect = $state({ x: 0, y: 0, w: 0, h: 0 })
  let pinConfig = $state({ root: null })
  let pinResize = null
  let pinAnimRaf = 0
  let pinBootstrapped = false
  let pinEnterShown = $state(false)
  let pinScrim = $state(0)
  let pinTintMix = $state(0)
  let pinExiting = $state(false)
  let pinExitTimer = 0
  let pinEnterTimer = 0
  // Pending dialog → workspace transfer while the last pinned tab lands in a pane.
  let pendingUnpin = null
  let pinTransferActive = $state(false)

  // Group tabs: group view id -> nested LayoutConfig.
  let groupLayouts = $state({})
  let groupSeq = 0
  let groupBootstrapped = false

  // Shell geometry for the glass backdrop: the blurred wallpaper copy inside the
  // The workspace area is aligned 1:1 with the sharp L0 wallpaper behind it.
  let rootNode = null
  let wsNode = null
  let rootSize = $state({ width: 1440, height: 900 })
  let wsRect = $state({ x: 6, y: 40, w: 1428, h: 830 })
  let leftRect = $state({ x: 6, y: 40, w: 220, h: 830 })
  let rightRect = $state({ x: 1214, y: 40, w: 240, h: 830 })

  const wsWidthPx = $derived(Math.max(0, wsRect.w))
  const incomingX = $derived(Math.abs(wsIncomingX) > 0.0001 ? Math.round(wsIncomingX * wsWidthPx * 1000) / 1000 : 0)
  const outgoingX = $derived(Math.abs(wsOutgoingX) > 0.0001 ? Math.round(wsOutgoingX * wsWidthPx * 1000) / 1000 : 0)
  const lensHeightPx = $derived(Math.max(1, wsRect.h))
  const lensIncomingPx = $derived(Math.abs(lensIncomingY) > 0.0001 ? Math.round(lensIncomingY * 100) / 100 : 0)
  const lensOutgoingPx = $derived(Math.abs(lensOutgoingY) > 0.0001 ? Math.round(lensOutgoingY * 100) / 100 : 0)
  const rightFullscreenSlotW = $derived(
    Math.max(
      rightPanelW + SIDEBAR_GUTTER,
      rootSize.width - ROOT_PAD - RAIL_FRAME_W - (leftOpen ? leftPanelW + SIDEBAR_GUTTER : 0)
    )
  )
  const rightSidebarW = $derived(
    activeLens === 'agent'
      ? Math.max(0, rightW)
      : rightW > rightPanelW + SIDEBAR_GUTTER + 0.5
        ? Math.max(0, rightW - SIDEBAR_GUTTER)
        : rightPanelW
  )

  const isGlass = $derived(material === 'glass')
  let titlebarOverlay = $state(getTitlebarOverlay())
  const inTitlebar = $derived(Boolean(titlebarOverlay && titlebarOverlay.height > 0))
  const titlebarBarClass = $derived(
    inTitlebar
      ? `pl-[${Math.max(0, titlebarOverlay.left - RAIL_FRAME_W)}px]`
      : ''
  )
  const railTopInset = $derived(
    inTitlebar ? Math.max(4, titlebarOverlay.height - 6) : 4
  )
  const mobileShell = $derived(rootSize.width < 640)
  const compactShell = $derived(rootSize.width < 1024)
  const hasPanes = $derived(Boolean(config?.root))
  const statusBtnClass = $derived(
    isGlass
      ? `group flex flex-row items-center gap-[5px] h-7 px-[7px] rounded border border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}] shrink-0`
      : 'group flex flex-row items-center gap-[5px] h-7 px-[7px] rounded border border-[var(--hl-frame)]/35 bg-[var(--hl-layer3muted)] hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65 shrink-0'
  )
  const cornerBtnClass = $derived(
    isGlass
      ? `flex items-center justify-center w-7 h-7 rounded border border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}] shrink-0`
      : 'flex items-center justify-center w-7 h-7 rounded border border-[var(--hl-frame)]/35 bg-[var(--hl-layer3muted)] hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65 shrink-0'
  )
  // Top bar sidebar toggles are ghost buttons: no plate or border at rest.
  const ghostToggleClass = $derived(
    isGlass
      ? `flex items-center justify-center ${mobileShell ? 'w-8 h-8' : 'w-6 h-6'} rounded bg-transparent hover:bg-[${HL_GLASS.layer3hover}] shrink-0`
      : `flex items-center justify-center ${mobileShell ? 'w-8 h-8' : 'w-6 h-6'} rounded bg-transparent hover:bg-[var(--hl-layer3hover)] shrink-0`
  )
  // Status stats borrow the workspace-tab mini-card shape: transparent bg, subtle border.
  const statChipClass = $derived(
    isGlass
      ? `flex flex-row items-center gap-1 h-6 px-2 rounded border border-[${HL_GLASS.borderSubtle}] bg-transparent shrink-0`
      : 'flex flex-row items-center gap-1 h-6 px-2 rounded border border-[var(--hl-frame)]/35 bg-transparent shrink-0'
  )
  const sidebarLook = $derived(
    isGlass
      ? ''
      : `border border-[var(--hl-frame)]/45 bg-[${HL.layer1}]`
  )
  const sideBtnLook = $derived(
    isGlass
      ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
      : 'border-[var(--hl-frame)]/35 bg-[var(--hl-layer3muted)] hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'
  )
  const sideHoverLook = $derived(
    isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'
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

  function refreshTitlebar() {
    const next = getTitlebarOverlay()
    const cur = titlebarOverlay
    if (!next && !cur) return
    if (next && cur && next.left === cur.left && next.height === cur.height) return
    if (!next && cur) { titlebarOverlay = null; return }
    titlebarOverlay = next
  }

  const TITLEBAR_DRAG_THRESHOLD = 4
  let titlebarDrag = null

  function titlebarPointerDown(ev) {
    if (!inTitlebar || ev.button !== 0) return
    const pt = pointOf(ev)
    titlebarDrag = { x: pt.x, y: pt.y, target: ev.currentTarget }
    setPointerCapture(ev.currentTarget)
  }

  function titlebarPointerMove(ev) {
    if (!titlebarDrag) return
    const pt = pointOf(ev)
    const dx = pt.x - titlebarDrag.x
    const dy = pt.y - titlebarDrag.y
    if (dx * dx + dy * dy < TITLEBAR_DRAG_THRESHOLD * TITLEBAR_DRAG_THRESHOLD) return
    const target = titlebarDrag.target
    titlebarDrag = null
    releasePointerCapture(target)
    startWindowDrag()
  }

  function titlebarPointerUp() {
    if (!titlebarDrag) return
    releasePointerCapture(titlebarDrag.target)
    titlebarDrag = null
  }

  function titlebarDoubleClick(ev) {
    if (!inTitlebar) return
    const name = ev.target?.objectName || ''
    if (name !== 'telemetry-bar' && name !== 'top-bar-fill') return
    toggleWindowZoom()
  }

  $effect(() => {
    const off = onViewportResize(() => {
      measureShell()
      refreshTitlebar()
    })
    return () => off?.()
  })

  $effect(() => subscribeFormulaSheet((rev) => {
    formulaRev = rev
  }))

  installHorizonFormulaDevtools()

  function applyFormulaSnappyLinear() {
    setFormula('curves.snappy', '$t')
  }
  function applyFormulaInvalid() {
    setFormula('curves.snappy', '$unknown($t)')
  }
  function applyFormulaDuration() {
    setFormula('tree.tabsMove.durationMs', '240')
  }
  function applyFormulaReset() {
    resetFormulas()
  }

  function onFormulaCmdKey(ev) {
    const key = String(ev.key || '').toLowerCase()
    if (key === 'l') applyFormulaSnappyLinear()
    else if (key === 'i') applyFormulaInvalid()
    else if (key === 'd') applyFormulaDuration()
    else if (key === 'r') applyFormulaReset()
  }

  function attachRoot(node) {
    rootNode = node
    measureShell()
    const off = onMoved(node, measureShell)
    const offWheel = onWheelOver(node, onLensWheel)
    return () => {
      off?.()
      offWheel?.()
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

  function attachSidebar(side) {
    return (node) => {
      sidebarNodes[side] = node
      const measure = () => {
        const r = getRect(node)
        if (r.width > 0.5 && r.height > 0.5) {
          const prev = side === 'left' ? leftRect : rightRect
          if (
            Math.abs(prev.x - r.x) > 0.5 ||
            Math.abs(prev.y - r.y) > 0.5 ||
            Math.abs(prev.w - r.width) > 0.5 ||
            Math.abs(prev.h - r.height) > 0.5
          ) {
            const next = { x: r.x, y: r.y, w: r.width, h: r.height }
            if (side === 'left') leftRect = next
            else rightRect = next
          }
        }
      }
      sidebarMeasures[side] = measure
      measure()
      const off = onMoved(node, measure)
      return () => {
        off?.()
        if (sidebarNodes[side] === node) sidebarNodes[side] = null
        if (sidebarMeasures[side] === measure) sidebarMeasures[side] = null
      }
    }
  }

  function attachSidebarToggle(side) {
    return (node) => {
      sidebarToggleNodes[side] = node
      return () => { if (sidebarToggleNodes[side] === node) sidebarToggleNodes[side] = null }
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
    const willOpen = side === 'left' ? !leftOpen : !rightOpen
    if (side === 'left') leftOpen = willOpen
    else rightOpen = willOpen
    if (side === 'right' && activeLens === 'agent' && !willOpen) {
      activeLens = 'workbench'
      navSearch = ''
      stopLensTransition()
    }
    const panelW =
      side === 'left' ? leftPanelW : activeLens === 'agent' && willOpen ? rightFullscreenSlotW : rightPanelW
    animateSidebar(side, willOpen ? panelW + SIDEBAR_GUTTER : 0)
    if (side === 'left' && activeLens === 'agent' && rightOpen) {
      animateSidebar('right', rightFullscreenSlotW)
    }
    if (compactShell) {
      if (willOpen) queueMicrotask(() => { const n = sidebarNodes[side]; if (n) focus(n) })
      else { const t = sidebarToggleNodes[side]; if (t) focus(t) }
    }
  }

  function stopLensTransition() {
    if (lensAnimRaf) {
      cancelFrame(lensAnimRaf)
      lensAnimRaf = 0
    }
    lensOutgoing = null
    lensIncomingY = 0
    lensOutgoingY = 0
  }

  function selectLens(id, list = railLenses) {
    if (!id || activeLens === id) return
    if (!list.some((lens) => lens.id === id)) return
    const oldId = activeLens
    const oldIdx = list.findIndex((lens) => lens.id === oldId)
    const nextIdx = list.findIndex((lens) => lens.id === id)
    const outgoingDef = activeLensDef
    const prevIncoming = lensHeightPx > 0 ? lensIncomingY / lensHeightPx : 0
    activeLens = id
    navSearch = ''
    if (id === 'agent') {
      if (!rightOpen) rightOpen = true
      if (!leftOpen) {
        leftOpen = true
        animateSidebar('left', leftPanelW + SIDEBAR_GUTTER)
      }
      animateSidebar('right', rightFullscreenSlotW)
    } else if (rightOpen) {
      animateSidebar('right', rightPanelW + SIDEBAR_GUTTER)
    }
    const animated =
      !tabMotion.snap &&
      effectiveMotion === 'full' &&
      oldId !== 'agent' &&
      id !== 'agent' &&
      oldIdx >= 0 &&
      nextIdx >= 0 &&
      lensHeightPx > 0
    if (!animated) {
      stopLensTransition()
      return
    }
    if (lensAnimRaf) {
      cancelFrame(lensAnimRaf)
      lensAnimRaf = 0
    }
    const plan = slidePlan({ activeIndex: oldIdx, incomingX: prevIncoming, nextIndex: nextIdx })
    lensOutgoing = {
      id: oldId,
      label: outgoingDef.label,
      workbench: oldId === 'workbench',
      config: oldId === 'workbench' && config?.root ? cloneConfig(config) : null
    }
    lensIncomingY = plan.incomingStartX * lensHeightPx
    lensOutgoingY = plan.outgoingStartX * lensHeightPx
    const startedAt = nowMs()
    const durationMs = tabMotion.durationMs
    const curve = tabMotion.curve
    const step = () => {
      const frame = slideFrame({
        startIncomingX: plan.incomingStartX,
        startOutgoingX: plan.outgoingStartX,
        endOutgoingX: plan.outgoingEndX,
        elapsedMs: nowMs() - startedAt,
        durationMs,
        curve
      })
      lensIncomingY = frame.incomingX * lensHeightPx
      lensOutgoingY = frame.outgoingX * lensHeightPx
      if (!frame.done) {
        lensAnimRaf = requestFrame(step)
      } else {
        lensAnimRaf = 0
        lensIncomingY = 0
        lensOutgoingY = 0
        lensOutgoing = null
      }
    }
    step()
  }

  function stepLens(delta) {
    const list = railLenses
    const idx = list.findIndex((lens) => lens.id === activeLens)
    if (idx < 0) return
    const next = Math.max(0, Math.min(list.length - 1, idx + delta))
    if (next === idx) return
    selectLens(list[next].id)
  }

  function createCustomLens() {
    const existing = railLenses
    customLensSeq += 1
    const id = `custom-${customLensSeq}`
    const lens = {
      id,
      label: customLensSeq === 1 ? 'New lens' : `New lens ${customLensSeq}`,
      icon: 'search',
      custom: true
    }
    customLenses = [...customLenses, lens]
    selectLens(id, [...existing, lens])
  }

  let lensWheelSwitchAt = 0
  function onLensWheel(ev) {
    const cmdMod = ev.metaKey || ev.ctrlKey
    if (!cmdMod || ev.altKey) return
    const dy = ev.deltaY || 0
    if (Math.abs(dy) < 0.5) return
    ev.preventDefault?.()
    const now = nowMs()
    if (now - lensWheelAt > 180) lensWheelAccum = 0
    lensWheelAt = now
    lensWheelAccum += dy
    if (lensWheelTimer) {
      clockClearTimeout(lensWheelTimer)
      lensWheelTimer = 0
    }
    lensWheelTimer = clockSetTimeout(() => {
      lensWheelAccum = 0
      lensWheelTimer = 0
    }, 160)
    if (Math.abs(lensWheelAccum) >= 36 && now - lensWheelSwitchAt >= 200) {
      const dir = lensWheelAccum > 0 ? 1 : -1
      lensWheelAccum = 0
      lensWheelSwitchAt = now
      stepLens(dir)
    }
  }

  function onSidebarResizeDown(side, ev) {
    if (ev.button !== undefined && ev.button !== 0) return
    if (sidebarAnims[side]) {
      cancelAnimationFrame(sidebarAnims[side])
      sidebarAnims[side] = 0
    }
    const pt = pointOf(ev)
    sidebarResize = {
      side,
      node: ev.currentTarget,
      pointerId: ev.pointerId,
      startX: pt.x,
      startW: side === 'left' ? leftPanelW : rightPanelW
    }
    setPointerCapture(ev.currentTarget, ev.pointerId)
  }

  function onSidebarResizeMove(ev) {
    if (!sidebarResize) return
    const pt = pointOf(ev)
    const dx = pt.x - sidebarResize.startX
    const raw = sidebarResize.side === 'left' ? sidebarResize.startW + dx : sidebarResize.startW - dx
    const next = clampSidebarWidth(raw, sidebarResize.startW)
    const side = sidebarResize.side
    if (side === 'left') {
      if (next === leftPanelW) return
      leftPanelW = next
      leftW = next + SIDEBAR_GUTTER
      if (activeLens === 'agent' && rightOpen) rightW = rightFullscreenSlotW
    } else {
      if (next === rightPanelW) return
      rightPanelW = next
      rightW = next + SIDEBAR_GUTTER
    }
    const measure = sidebarMeasures[side]
    if (measure) measure()
  }

  function onSidebarResizeUp() {
    if (!sidebarResize) return
    const { node, pointerId } = sidebarResize
    sidebarResize = null
    releasePointerCapture(node, pointerId)
    const persisted = loadExtraSettings()
    persisted.leftSidebarWidth = leftPanelW
    persisted.rightSidebarWidth = rightPanelW
    saveExtraSettings(persisted)
    bootExtra.leftSidebarWidth = leftPanelW
    bootExtra.rightSidebarWidth = rightPanelW
  }

  function activateViewFromNav(viewId) {
    stageApi?.activateView?.(viewId)
  }

  function stopWorkspaceTransition() {
    if (wsAnimRaf) {
      cancelFrame(wsAnimRaf)
      wsAnimRaf = 0
    }
    wsOutgoing = null
    wsIncomingX = 0
    wsOutgoingX = 0
  }

  function switchDesk(index, cause = 'pointer') {
    if (activeLens !== 'workbench') selectLens('workbench')
    if (index === activeDesk || index < 0 || index >= desks.length) return
    hapticTick('detent')
    if (wsAnimRaf) {
      cancelFrame(wsAnimRaf)
      wsAnimRaf = 0
    }
    const oldIndex = activeDesk
    const oldConfig = config
    const prevIncomingX = wsIncomingX
    desks[oldIndex] = oldConfig
    activeDesk = index
    config = desks[index]
    const animated = !tabMotion.snap && wsWidthPx > 0
    if (!animated) {
      wsOutgoing = null
      wsIncomingX = 0
      wsOutgoingX = 0
      return
    }
    const plan = slidePlan({ activeIndex: oldIndex, incomingX: prevIncomingX, nextIndex: index })
    wsOutgoing = { config: oldConfig }
    wsIncomingX = plan.incomingStartX
    wsOutgoingX = plan.outgoingStartX
    const startedAt = nowMs()
    const durationMs = tabMotion.durationMs
    const curve = tabMotion.curve
    const step = () => {
      const frame = slideFrame({
        startIncomingX: plan.incomingStartX,
        startOutgoingX: plan.outgoingStartX,
        endOutgoingX: plan.outgoingEndX,
        elapsedMs: nowMs() - startedAt,
        durationMs,
        curve
      })
      wsIncomingX = frame.incomingX
      wsOutgoingX = frame.outgoingX
      if (!frame.done) {
        wsAnimRaf = requestFrame(step)
      } else {
        wsAnimRaf = 0
        wsIncomingX = 0
        wsOutgoingX = 0
        wsOutgoing = null
      }
    }
    step()
  }

  function attachWorkspaceButton(di) {
    return (node) => {
      wsButtonNodes.set(di, node)
      return () => {
        if (wsButtonNodes.get(di) === node) wsButtonNodes.delete(di)
      }
    }
  }

  function focusWorkspaceButton(di) {
    setTimeout(() => {
      const node = wsButtonNodes.get(di)
      if (node) focus(node)
    }, 0)
  }

  function stepWorkspaceEntering() {
    wsEnterRaf = 0
    if (wsEntering.size === 0) return
    const now = nowMs()
    let animating = false
    const next = new Map()
    wsEntering.forEach((entry, di) => {
      const frame = tabEnterFrame(now - entry.startedAt, entry.durationMs, entry.curveName)
      if (frame.done) return
      animating = true
      next.set(di, { ...entry, eased: frame.eased })
    })
    wsEntering = next
    if (animating) wsEnterRaf = requestFrame(stepWorkspaceEntering)
  }

  function markWorkspaceEntering(index) {
    if (structuralSnap || tabMotion.snap) return
    const next = new Map(wsEntering)
    next.set(index, {
      startedAt: nowMs(),
      durationMs: tabMotion.durationMs,
      curveName: tabMotion.curveName,
      eased: 0
    })
    wsEntering = next
    if (!wsEnterRaf) wsEnterRaf = requestFrame(stepWorkspaceEntering)
  }

  function addWorkspace() {
    const index = desks.length
    const cfg = makeDeskConfig(index)
    viewTitles = { ...viewTitles, ...generatedDeskTitles(index) }
    viewIcons = { ...viewIcons, ...generatedDeskIcons(index) }
    desks = [...desks, cfg]
    deskNames = [...deskNames, `Workspace ${index + 1}`]
    deskIcons = [...deskIcons, WS_ICON_CHOICES[index % WS_ICON_CHOICES.length]]
    markWorkspaceEntering(index)
    switchDesk(index, 'pointer')
    focusWorkspaceButton(index)
  }

  function attachWorkspaceStrip(node) {
    wsStripNode = node
    scheduleWorkspaceSync()
    return () => {
      if (wsStripNode === node) wsStripNode = null
    }
  }

  function measureWorkspaceTabs() {
    const out = new Map()
    if (!wsStripNode) return out
    const sr = getRect(wsStripNode)
    for (const [di, node] of wsButtonNodes) {
      const r = getRect(node)
      if (!(r.width > 0.5 && r.height > 0.5)) continue
      out.set(di, { x: r.x - sr.x, y: r.y - sr.y, w: r.width, h: r.height })
    }
    return out
  }

  function startWorkspaceFlip(deltas) {
    if (wsFlipRaf) {
      cancelFrame(wsFlipRaf)
      wsFlipRaf = 0
    }
    if (structuralSnap || tabMotion.snap) {
      wsFlipDx = new Map()
      return
    }
    const startedAt = nowMs()
    const dur = Math.max(1, tabMotion.durationMs)
    const curve = tabMotion.curve
    const step = () => {
      const frame = tabFlipFrame(1, nowMs() - startedAt, dur, curve)
      if (frame.done) {
        wsFlipDx = new Map()
        wsFlipRaf = 0
        return
      }
      const rem = 1 - frame.eased
      const next = new Map()
      deltas.forEach((dx, di) => {
        const cur = Math.round(dx * rem)
        if (cur !== 0) next.set(di, cur)
      })
      wsFlipDx = next
      wsFlipRaf = requestFrame(step)
    }
    step()
  }

  function measureWorkspacePillTarget() {
    if (!wsStripNode) return null
    const sr = getRect(wsStripNode)
    const node = wsButtonNodes.get(activeDesk)
    if (!node) return null
    const r = getRect(node)
    if (!(r.width > 0.5 && r.height > 0.5)) return null
    return { x: r.x - sr.x, y: r.y - sr.y, w: r.width, h: r.height }
  }

  function snapWorkspacePill() {
    if (wsPillRaf) {
      cancelFrame(wsPillRaf)
      wsPillRaf = 0
    }
    wsPillFollowUntil = 0
    const target = measureWorkspacePillTarget()
    if (target) wsPillRect = target
  }

  function animateWorkspacePill(target) {
    if (wsPillRaf) {
      cancelFrame(wsPillRaf)
      wsPillRaf = 0
    }
    const prev = wsPillRect
    const same =
      prev &&
      Math.abs(prev.x - target.x) <= 0.5 &&
      Math.abs(prev.y - target.y) <= 0.5 &&
      Math.abs(prev.w - target.w) <= 0.5 &&
      Math.abs(prev.h - target.h) <= 0.5
    if (!prev || tabMotion.snap || same) {
      wsPillRect = target
      return
    }
    const from = { ...prev }
    const startedAt = nowMs()
    const dur = Math.max(1, tabMotion.durationMs)
    const curve = tabMotion.curve
    if (collapseInactiveTabs) wsPillFollowUntil = startedAt + tabMotion.durationMs + TAB_PILL_FOLLOW_GRACE_MS
    else wsPillFollowUntil = 0
    const step = () => {
      wsPillRaf = 0
      const now = nowMs()
      const raw = Math.min(1, (now - startedAt) / dur)
      const eased = curve(raw)
      const currentTarget = measureWorkspacePillTarget() ?? target
      if (raw >= 1) {
        wsPillRect = currentTarget
        if (collapseInactiveTabs && now < wsPillFollowUntil) {
          wsPillRaf = requestFrame(followStep)
        }
        return
      }
      wsPillRect = {
        x: from.x + (currentTarget.x - from.x) * eased,
        y: from.y + (currentTarget.y - from.y) * eased,
        w: from.w + (currentTarget.w - from.w) * eased,
        h: from.h + (currentTarget.h - from.h) * eased
      }
      wsPillRaf = requestFrame(step)
    }
    const followStep = () => {
      wsPillRaf = 0
      const now = nowMs()
      const currentTarget = measureWorkspacePillTarget()
      if (currentTarget) wsPillRect = currentTarget
      if (collapseInactiveTabs && now < wsPillFollowUntil) {
        wsPillRaf = requestFrame(followStep)
      }
    }
    if (!wsPillRaf) wsPillRaf = requestFrame(step)
  }

  function syncWorkspaceTabs() {
    if (!wsStripNode) return
    const next = measureWorkspaceTabs()
    if (next.size === 0) return
    const prevLefts = new Map()
    wsLastRects.forEach((r, di) => prevLefts.set(di, r.x))
    const nextLefts = new Map()
    next.forEach((r, di) => nextLefts.set(di, r.x))
    const deltas = computeTabFlipDeltas(prevLefts, nextLefts, TAB_FLIP_THRESHOLD_PX)
    if (wsLastRects.size > 0 && !structuralSnap && !tabMotion.snap && deltas.size > 0) {
      startWorkspaceFlip(deltas)
    } else {
      if (wsFlipRaf) {
        cancelFrame(wsFlipRaf)
        wsFlipRaf = 0
      }
      wsFlipDx = new Map()
    }
    const target = next.get(activeDesk) ?? null
    if (target) animateWorkspacePill(target)
    wsLastRects = next
  }

  function scheduleWorkspaceSync() {
    if (wsSyncTimer) clockClearTimeout(wsSyncTimer)
    wsSyncTimer = clockSetTimeout(() => {
      wsSyncTimer = 0
      syncWorkspaceTabs()
    }, 0)
  }

  $effect(() => {
    activeDesk
    collapseInactiveTabs
    desks.length
    deskNames
    wsRenaming
    mobileShell
    scheduleWorkspaceSync()
  })

  // Immediately clear live workspace animations when effectiveMotion drops below 'full'.
  // Untrack the body so reduced tab-local animations still run at their clamped duration.
  $effect(() => {
    const eff = effectiveMotion
    const sr = systemReduced
    if (eff !== 'full' || sr) {
      untrack(() => {
        if (wsFlipRaf) {
          cancelFrame(wsFlipRaf)
          wsFlipRaf = 0
        }
        if (wsPillRaf) {
          cancelFrame(wsPillRaf)
          wsPillRaf = 0
        }
        if (wsEnterRaf) {
          cancelFrame(wsEnterRaf)
          wsEnterRaf = 0
        }
        wsFlipDx = new Map()
        wsEntering = new Map()
        wsPillFollowUntil = 0
        snapWorkspacePill()
        const measured = measureWorkspaceTabs()
        if (measured.size > 0) wsLastRects = measured
      })
    }
  })

  $effect(() => {
    return () => {
      if (wsSyncTimer) clockClearTimeout(wsSyncTimer)
      if (wsFlipRaf) cancelFrame(wsFlipRaf)
      if (wsPillRaf) cancelFrame(wsPillRaf)
      if (wsEnterRaf) cancelFrame(wsEnterRaf)
      if (wsAnimRaf) cancelFrame(wsAnimRaf)
      if (sidebarAnims.left) cancelFrame(sidebarAnims.left)
      if (sidebarAnims.right) cancelFrame(sidebarAnims.right)
    }
  })

  // Rolling FPS + frame-time sampler for the top-right debug readout.
  $effect(() => {
    let raf = 0
    let alive = true
    let frames = 0
    let windowStart = Date.now()
    const step = () => {
      if (!alive) return
      const now = Date.now()
      frames += 1
      const elapsed = now - windowStart
      if (elapsed >= 500) {
        const fps = Math.round((frames * 1000) / elapsed)
        const frameMs = Math.round((elapsed / frames) * 10) / 10
        if (fps !== fpsStats.fps || frameMs !== fpsStats.frameMs) {
          fpsStats = { fps, frameMs }
        }
        frames = 0
        windowStart = now
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
  })

  function focusRenameInput() {
    setTimeout(() => {
      if (wsRenameInputEl) focus(wsRenameInputEl)
    }, 0)
  }

  function setWorkspaceName(name) {
    const next = [...deskNames]
    next[activeDesk] = name && name.trim().length > 0 ? name.trim() : `Workspace ${activeDesk + 1}`
    deskNames = next
  }

  function wsLabel(index) {
    const name = deskNames[index]
    return name && name.length > 0 ? name : `Workspace ${index + 1}`
  }

  function beginRenameDesk(index) {
    const di = index ?? activeDesk
    if (di !== activeDesk) switchDesk(di)
    const cur = deskNames[di]
    wsRenameDraft = cur && cur !== `Workspace ${di + 1}` ? cur : ''
    wsRenaming = di
    settingsOpen = false
    focusRenameInput()
  }

  function commitRenameDesk() {
    if (wsRenaming === null) return
    const i = wsRenaming
    const next = [...deskNames]
    const v = wsRenameDraft.trim()
    next[i] = v.length > 0 ? v : `Workspace ${i + 1}`
    deskNames = next
    wsRenaming = null
    wsRenameInputEl = null
    focusWorkspaceButton(i)
  }

  function cancelRenameDesk() {
    if (wsRenaming === null) return
    const i = wsRenaming
    wsRenaming = null
    wsRenameInputEl = null
    focusWorkspaceButton(i)
  }

  function chooseDeskIcon(name) {
    const next = [...deskIcons]
    next[activeDesk] = name
    deskIcons = next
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
    return pinMorphTargetRect(mode, wsRect, mobileShell, pinDockWidth)
  }

  function cancelPinAnim() {
    if (pinAnimRaf) {
      cancelAnimationFrame(pinAnimRaf)
      pinAnimRaf = 0
    }
  }

  // Pin chassis coordinates are relative to the workspace area, while stage
  // pane rects are in window coordinates: shift by the card's origin.
  function stageRectToChassis(r) {
    if (!r || !(r.w > 0) || !(r.h > 0)) return null
    return { x: r.x - wsRect.x, y: r.y - wsRect.y, w: r.w, h: r.h }
  }

  function pinSourceRect(paneId, viewId) {
    const r = stageApi?.getPaneRect?.(paneId) ?? stageApi?.getViewRect?.(viewId)
    return stageRectToChassis(r)
  }

  function animatePinRect(target, opts = {}) {
    cancelPinAnim()
    const targetMode = opts.mode ?? pinMode
    const toScrim = opts.toScrim ?? (targetMode === 'modal' ? 0.5 : 0)
    const toTint = opts.toTint ?? (targetMode === 'modal' ? 1 : 0)
    const fromScrim = pinScrim
    const fromMix = pinTintMix
    const onDone = opts.onDone
    const instant = motionTier !== 'full' || systemReduced || opts.instant
    const targetGeo = { x: target.x, y: target.y, w: target.w, h: target.h }
    if (instant) {
      pinRect = targetGeo
      pinScrim = toScrim
      pinTintMix = toTint
      onDone?.()
      return
    }
    const from = { ...pinRect }
    const startedAt = Date.now()
    const dur = opts.duration ?? 280
    const step = () => {
      const raw = Math.min(1, (Date.now() - startedAt) / dur)
      const sample = samplePinMorph(from, targetGeo, fromScrim, toScrim, raw)
      pinRect = { x: sample.x, y: sample.y, w: sample.w, h: sample.h }
      pinScrim = sample.scrim
      pinTintMix = fromMix + ((toTint - fromMix) * sample.progress)
      if (raw < 1) {
        pinAnimRaf = requestAnimationFrame(step)
      } else {
        pinAnimRaf = 0
        pinRect = targetGeo
        pinScrim = toScrim
        pinTintMix = toTint
        onDone?.()
      }
    }
    step()
  }

  function animatePinTo(target, nextMode = pinMode) {
    animatePinRect(target, {
      mode: nextMode,
      toScrim: nextMode === 'modal' ? 0.5 : 0,
      toTint: nextMode === 'modal' ? 1 : 0
    })
  }

  function finishPendingUnpin() {
    const job = pendingUnpin
    if (!job) return false
    pendingUnpin = null
    pinTransferActive = false
    cancelPinAnim()
    const prevPinRoot = pinConfig.root
    const nextPin = removeViewFromLayout(pinConfig, job.viewId)
    const dest =
      findPaneById(config.root, job.destPaneId) ??
      findPaneById(config.root, stageApi?.getFocusedPaneId?.()) ??
      (config.root ? findFirstTabGroup(config.root) : null)
    if (dest) {
      stageApi?.captureBefore('pointer')
      const prev = config.root
      dest.tabs.push(job.viewId)
      dest.activeTabIndex = dest.tabs.length - 1
      if (dest.tabs.length > 1 && dest.grouped === false) delete dest.grouped
      ensureTabGroupIds(config.root, prev)
      config = { ...config }
    }
    if (!nextPin.root) {
      pinConfig = { root: null }
    } else {
      ensureTabGroupIds(nextPin.root, prevPinRoot)
      pinConfig = nextPin
    }
    cancelPinEnter()
    if (pinExitTimer) {
      clearTimeout(pinExitTimer)
      pinExitTimer = 0
    }
    pinExiting = false
    pinOpen = false
    pinScrim = 0
    pinTintMix = 0
    return true
  }

  function ensurePinConfig() {
    const group = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    if (!group || group.tabs.length === 0) {
      pinConfig = { root: { id: 'p-pin', tabs: ['v-pin-note'], activeTabIndex: 0 } }
    }
  }

  function beginPinEnter() {
    if (pinEnterTimer) {
      clearTimeout(pinEnterTimer)
      pinEnterTimer = 0
    }
    if (pinExitTimer) {
      clearTimeout(pinExitTimer)
      pinExitTimer = 0
    }
    pinExiting = false
    pinEnterShown = false
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        pinEnterShown = true
      })
    })
  }

  function cancelPinEnter() {
    if (pinEnterTimer) {
      clearTimeout(pinEnterTimer)
      pinEnterTimer = 0
    }
    pinEnterShown = false
  }

  function closePin() {
    if (pendingUnpin) {
      finishPendingUnpin()
      return
    }
    if (!pinOpen && !pinExiting) return
    cancelPinAnim()
    cancelPinEnter()
    if (motionTier !== 'full' || systemReduced) {
      pinExiting = false
      pinOpen = false
      return
    }
    pinExiting = true
    if (pinExitTimer) clearTimeout(pinExitTimer)
    pinExitTimer = setTimeout(() => {
      pinExitTimer = 0
      pinExiting = false
      pinOpen = false
    }, 160)
  }

  function presentPinOpen(sourceRect) {
    const target = pinTargetRect(pinMode)
    const toScrim = pinMode === 'modal' ? 0.5 : 0
    const toTint = pinMode === 'modal' ? 1 : 0
    const canMorph =
      sourceRect &&
      sourceRect.w > 0 &&
      sourceRect.h > 0 &&
      motionTier === 'full' &&
      !systemReduced
    cancelPinAnim()
    cancelPinEnter()
    if (pinExitTimer) {
      clearTimeout(pinExitTimer)
      pinExitTimer = 0
    }
    pinExiting = false
    pinOpen = true
    if (canMorph) {
      pinEnterShown = true
      pinRect = { x: sourceRect.x, y: sourceRect.y, w: sourceRect.w, h: sourceRect.h }
      pinScrim = 0
      pinTintMix = 0
      animatePinRect(target, { toScrim, toTint })
      return
    }
    pinRect = target
    pinScrim = toScrim
    pinTintMix = toTint
    beginPinEnter()
  }

  function togglePinOpen() {
    if (pendingUnpin) {
      finishPendingUnpin()
      return
    }
    hapticTick('toggle')
    if (!pinOpen || pinExiting) {
      ensurePinConfig()
      if (pinMode === 'dock') stageApi?.captureBefore('pointer')
      presentPinOpen(null)
    } else {
      if (pinMode === 'dock') stageApi?.captureBefore('pointer')
      cancelPinAnim()
      cancelPinEnter()
      closePin()
    }
  }

  function togglePinMode() {
    if (pendingUnpin) {
      finishPendingUnpin()
      return
    }
    if (!pinOpen) {
      pinMode = 'dock'
      ensurePinConfig()
      stageApi?.captureBefore('pointer')
      pinOpen = true
      pinRect = pinTargetRect('dock')
      pinScrim = 0
      pinTintMix = 0
      beginPinEnter()
      return
    }
    const nextMode = pinMode === 'modal' ? 'dock' : 'modal'
    stageApi?.captureBefore('pointer')
    pinMode = nextMode
    animatePinTo(pinTargetRect(nextMode), nextMode)
  }

  function handlePinActiveTab(paneId, viewId) {
    if (!viewId) return
    if (pendingUnpin) finishPendingUnpin()
    if (summary.tabs <= 1) {
      stageApi?.triggerShake(paneId)
      return
    }
    const sourceRect = pinSourceRect(paneId, viewId)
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
    if (group.tabs.length > 1 && group.grouped === false) delete group.grouped
    pinConfig = nextPin
    if (!wasOpen) presentPinOpen(sourceRect)
  }

  function handleUnpinActiveTab(paneId, viewId) {
    if (!viewId || !pinConfig?.root) return
    if (pendingUnpin) {
      finishPendingUnpin()
      return
    }
    const nextPin = removeViewFromLayout(pinConfig, viewId)
    const dest =
      findPaneById(config.root, stageApi?.getFocusedPaneId?.()) ??
      (config.root ? findFirstTabGroup(config.root) : null)
    const destRect = stageRectToChassis(dest ? stageApi?.getPaneRect?.(dest.id) : null)
    const canMorph =
      dest &&
      destRect &&
      motionTier === 'full' &&
      !systemReduced
    if (canMorph) {
      cancelPinEnter()
      if (pinExitTimer) {
        clearTimeout(pinExitTimer)
        pinExitTimer = 0
      }
      pinExiting = false
      pinEnterShown = true
      pendingUnpin = { viewId, destPaneId: dest.id }
      pinTransferActive = true
      animatePinRect(
        destRect,
        {
          toScrim: 0,
          toTint: 0,
          onDone: () => {
            if (pendingUnpin) finishPendingUnpin()
          }
        }
      )
      return
    }
    if (dest) {
      stageApi?.captureBefore('pointer')
      const prev = config.root
      dest.tabs.push(viewId)
      dest.activeTabIndex = dest.tabs.length - 1
      if (dest.tabs.length > 1 && dest.grouped === false) delete dest.grouped
      ensureTabGroupIds(config.root, prev)
      config = { ...config }
    }
    if (!nextPin.root) {
      pinConfig = { root: null }
      closePin()
    } else {
      ensureTabGroupIds(nextPin.root, pinConfig.root)
      pinConfig = nextPin
      closePin()
    }
  }

  function handlePinAddTab(paneConfig, insertAt) {
    const fromIdx = paneConfig.activeTabIndex
    const newId = `v-${++seq}`
    const at = Number.isInteger(insertAt) ? Math.max(0, Math.min(insertAt, paneConfig.tabs.length)) : paneConfig.tabs.length
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    paneConfig.tabs.splice(at, 0, newId)
    paneConfig.activeTabIndex = at
    if (paneConfig.tabs.length > 1 && paneConfig.grouped === false) delete paneConfig.grouped
    pinConfig = { ...pinConfig }
    pinStageApi?.animateNewTab?.(paneConfig.id, fromIdx, at)
    return true
  }

  function handlePinInsertPaneAtGutter(resizerId) {
    const newId = `v-${++seq}`
    const result = insertPaneAtGutter(pinConfig, resizerId, newId)
    if (!result?.newViewId) return false
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    pinConfig = result.config
    return true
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
      closePin()
      dropGroupLayouts([viewId])
      return
    }
    ensureTabGroupIds(next.root, prev)
    pinConfig = next
    dropGroupLayouts([viewId])
  }

  function applyPinClosePane(tabIds) {
    if (!tabIds || tabIds.length === 0) return
    const prev = pinConfig.root
    let next = pinConfig
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(next, tabIds[i])
      if (!res.root) {
        pinConfig = { root: null }
        closePin()
        dropGroupLayouts(tabIds)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, prev)
    pinConfig = next
    dropGroupLayouts(tabIds)
  }

  function handlePinDragMove(clientX, clientY, payload) {
    stageApi?.externalDragMove?.(clientX, clientY, payload)
  }

  function handlePinDragCancel() {
    stageApi?.externalDragCancel?.()
  }

  function handlePinDropToWorkspace(clientX, clientY, payload) {
    if (pendingUnpin) finishPendingUnpin()
    if (!payload || !payload.tabIds || payload.tabIds.length === 0) return false
    const drop = stageApi?.externalDragEnd?.(clientX, clientY, payload)
    if (!drop) return false
    const tabIds = [...payload.tabIds]
    const activeTabId = payload.activeTabId

    let nextPin = cloneConfig(pinConfig)
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(nextPin, tabIds[i])
      if (!res.root) {
        nextPin = { root: null }
        break
      }
      nextPin = res
    }

    let nextOuter = null
    const nextGroups = { ...groupLayouts }
    if (drop.targetKind === 'group') {
      const gcfg = groupLayouts[drop.targetGroupId]
      if (!gcfg?.root) return false
      const nextT = cloneConfig(gcfg)
      if (!insertTabsIntoConfig(nextT, drop.targetPaneId, drop.hoverKind, drop.side, drop.tabIndex, tabIds, activeTabId)) return false
      ensureTabGroupIds(nextT.root, gcfg.root)
      nextGroups[drop.targetGroupId] = nextT
    } else {
      nextOuter = cloneConfig(config)
      if (!nextOuter.root) return false
      if (!insertTabsIntoConfig(nextOuter, drop.targetPaneId, drop.hoverKind, drop.side, drop.tabIndex, tabIds, activeTabId)) return false
      ensureTabGroupIds(nextOuter.root, config.root)
    }

    stageApi?.captureBefore('pointer')
    if (nextOuter) config = nextOuter
    groupLayouts = nextGroups
    if (nextPin.root) {
      ensureTabGroupIds(nextPin.root, pinConfig.root)
      pinConfig = nextPin
      if (pinMode === 'modal') {
        cancelPinEnter()
        closePin()
      }
    } else {
      pinConfig = { root: null }
      cancelPinEnter()
      closePin()
    }
    return true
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

  function pinNavView(viewId) {
    const loc = locateView(viewId)
    if (!loc) return
    if (loc.groupId) handleGroupPinView(loc.groupId, loc.paneId, viewId)
    else handlePinActiveTab(loc.paneId, viewId)
  }

  function unpinNavView(viewId) {
    const grp = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    if (grp) handleUnpinActiveTab(grp.id, viewId)
  }

  function unpinFocusedPinTab() {
    const pid = pinStageApi?.getFocusedPaneId?.()
    const pane =
      findPaneById(pinConfig?.root, pid) ?? (pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null)
    const vid = pane?.tabs[pane.activeTabIndex]
    if (vid) handleUnpinActiveTab(pane.id, vid)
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
    const off = onMotionChange(() => {
      systemReduced = prefersReducedMotion()
    })
    return () => off?.()
  })

  $effect(() => {
    if (tabMotion.snap && wsOutgoing) {
      stopWorkspaceTransition()
    }
  })

  $effect(() => {
    if (startGroup && !groupBootstrapped) {
      groupBootstrapped = true
      handleNewGroupTab('p-main')
    }
  })

  $effect(() => {
    const off = onWindowKeyDown((ev) => {
      // The confirmation dialog owns keys while it is open; AlertDialog handles
      // Escape itself. Don't let app chords or Escape mutate the stage/pin behind it.
      if (pendingPaneClose) return
      const k = shortcutKey(ev)
      if (k === 'Escape' && compactShell && (leftOpen || rightOpen)) {
        ev.preventDefault?.()
        const side = leftOpen ? 'left' : 'right'
        leftOpen = false; rightOpen = false
        animateSidebar('left', 0); animateSidebar('right', 0)
        const t = sidebarToggleNodes[side]
        if (t) focus(t)
        return
      }
      if (k === 'Tab' && compactShell && (leftOpen || rightOpen)) {
        ev.preventDefault?.()
        const side = leftOpen ? 'left' : 'right'
        const t = sidebarToggleNodes[side]
        const n = sidebarNodes[side]
        if (getActiveNode() === n && t) focus(t)
        else if (n) focus(n)
        return
      }
      if (k === 'Escape' && pinOpen && pinMode === 'modal') {
        ev.preventDefault?.()
        closePin()
        return
      }
      if (contextMenu && k === 'Escape') {
        ev.preventDefault?.()
        contextMenu = null
        return
      }
      if (navDrag && k === 'Escape') {
        ev.preventDefault?.()
        onNavRowCancel()
        skipNextNavClick = true
        setTimeout(() => { skipNextNavClick = false }, 0)
        return
      }
      if (k === 'Escape') {
        const exited = pinOpen
          ? pinStageApi?.exitPaneFullscreen?.()
          : stageApi?.exitPaneFullscreen?.()
        if (exited) {
          ev.preventDefault?.()
          return
        }
      }
      // The pin dialog is a stage of its own: while it is open, tab chords act
      // on its focused pane instead of the workspace stage underneath it.
      const tabApi = pinOpen && pinStageApi ? pinStageApi : stageApi
      // Qt swaps Ctrl/Meta on macOS: Command arrives as ctrlKey there.
      const cmdMod = ev.metaKey || ev.ctrlKey
      // Super+Alt+Left/Right switches workspaces; Up/Down traverses lenses.
      if (cmdMod && ev.altKey) {
        if (k === 'ArrowLeft') {
          ev.preventDefault?.()
          switchDesk(activeDesk - 1, 'pointer')
          return
        }
        if (k === 'ArrowRight') {
          ev.preventDefault?.()
          switchDesk(activeDesk + 1, 'pointer')
          return
        }
        if (k === 'ArrowUp') {
          ev.preventDefault?.()
          stepLens(-1)
          return
        }
        if (k === 'ArrowDown') {
          ev.preventDefault?.()
          stepLens(1)
          return
        }
        if (k === 'g' || k === 'G') {
          ev.preventDefault?.()
          handleLeavePaneGroup()
          return
        }
        return
      }
      const cmd = cmdMod && !ev.altKey
      if (cmd) {
        if (k === 'g' || k === 'G') {
          ev.preventDefault?.()
          handleTogglePaneGroup()
          return
        }
        if (k === '/') {
          ev.preventDefault?.()
          togglePinOpen()
          return
        }
        if (k === ' ' || k === 'Space') {
          ev.preventDefault?.()
          tabApi?.addFocusedTab?.()
          return
        }
        if (k === ',') {
          ev.preventDefault?.()
          tabApi?.switchFocusedTab?.(-1)
          return
        }
        if (k === '.') {
          ev.preventDefault?.()
          tabApi?.switchFocusedTab?.(1)
          return
        }
        if (k === 'p' || k === 'P') {
          ev.preventDefault?.()
          if (pinOpen) unpinFocusedPinTab()
          else pinFocusedWorkspaceTab()
          return
        }
        if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
          ev.preventDefault?.()
          const dir =
            k === 'ArrowLeft' ? 'left' : k === 'ArrowRight' ? 'right' : k === 'ArrowUp' ? 'up' : 'down'
          tabApi?.activatePaneDirection?.(dir)
          return
        }
        if (k === '[') {
          ev.preventDefault?.()
          toggleSidebar('left')
          return
        }
        if (k === ']') {
          ev.preventDefault?.()
          toggleSidebar('right')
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
        tabApi?.moveFocusedTab?.(-1)
        return
      }
      if (k === '.') {
        ev.preventDefault?.()
        tabApi?.moveFocusedTab?.(1)
        return
      }
      if (k === 'x' || k === 'X') {
        ev.preventDefault?.()
        tabApi?.closeFocusedTab?.()
        return
      }
      if (k === 'p' || k === 'P') {
        ev.preventDefault?.()
        if (ev.shiftKey) {
          if (pinOpen) unpinFocusedPinTab()
          else pinFocusedWorkspaceTab()
        }
        return
      }
      if ((k === 'f' || k === 'F') && ev.shiftKey) {
        ev.preventDefault?.()
        tabApi?.togglePaneFullscreen?.()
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

  const navTree = $derived.by(() => {
    if (!config?.root) return []
    const walkConfig = (cfg, prefix, depth) => {
      if (!cfg?.root) return []
      const solvedNav = computeLayoutRects(
        cfg.root,
        depth === 0 ? { width: 1024, height: 620 } : { width: 800, height: 500 },
        HORIZON_METRICS
      )
      return solvedNav.paneList.map((p, idx) => {
        const paneKey = `${prefix}-${p.id}`
        return {
          kind: 'pane',
          id: paneKey,
          label: `Pane ${idx + 1}`,
          depth,
          tabs: p.config.tabs.length,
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
              children: isGroup ? walkConfig(groupLayouts[vid], `${paneKey}-${vid}`, depth + 2) : []
            }
          })
        }
      })
    }
    return walkConfig(config, 'root', 0)
  })

  const pinnedViewIds = $derived.by(() => {
    if (!pinConfig?.root) return []
    const solvedPin = computeLayoutRects(pinConfig.root, { width: 420, height: 320 }, HORIZON_METRICS)
    const out = []
    for (let i = 0; i < solvedPin.paneList.length; i++) {
      const tabs = solvedPin.paneList[i].config.tabs
      for (let t = 0; t < tabs.length; t++) if (out.indexOf(tabs[t]) === -1) out.push(tabs[t])
    }
    return out
  })

  function navMatches(node, q) {
    return (
      String(node.label ?? '').toLowerCase().indexOf(q) !== -1 ||
      String(node.viewId ?? node.id ?? '').toLowerCase().indexOf(q) !== -1
    )
  }

  const NAV_INDENT = 16

  function navSectionBg(node) {
    if (!node.sectionActive) return ''
    return `bg-[var(--hl-fg)]/5 ${node.sectionStart ? 'rounded-t' : ''} ${node.sectionEnd ? 'rounded-b' : ''}`
  }

  const navRows = $derived.by(() => {
    const q = navSearch.trim().toLowerCase()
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
        const collapsed = navCollapsed.has(node.id) && !q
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
          collapsed,
          sectionId: sec?.id ?? null,
          sectionStart: isStart,
          sectionEnd: false,
          sectionActive: false
        }
        rows.push(row)
        if (sec) sec.rows.push(row)
        if (sec && node.viewId && node.viewId === navSelectedId) sec.active = true
        if (hasChildren && !collapsed) walk(node.children, sec)
      }
    }
    walk(filter(navTree), null)
    for (const sec of sections) {
      if (sec.rows.length) sec.rows[sec.rows.length - 1].sectionEnd = true
      for (const row of sec.rows) row.sectionActive = sec.active
    }
    return rows
  })

  const pinnedNavRows = $derived.by(() => {
    const q = navSearch.trim().toLowerCase()
    const rows = []
    for (let i = 0; i < pinnedViewIds.length; i++) {
      const vid = pinnedViewIds[i]
      const row = { viewId: vid, label: viewTitles[vid] ?? vid, icon: viewIcons[vid] ?? 'file' }
      if (!q || navMatches(row, q)) rows.push(row)
    }
    return rows
  })

  function toggleNav(nodeId) {
    const next = new Set(navCollapsed)
    if (next.has(nodeId)) next.delete(nodeId)
    else next.add(nodeId)
    navCollapsed = next
  }

  // Row actions ride along on hover; keyboard focus reveals them too.
  function navActionsLook(viewId) {
    return navRevealId === viewId ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
  }

  function navReveal(viewId) {
    navRevealId = viewId
  }

  function navHideReveal(viewId) {
    if (navRevealId === viewId) navRevealId = null
  }

  function navRowMenu(ev, node) {
    if (node.kind === 'group') contextGroupNavMenu(ev, node)
    else contextNavViewMenu(ev, node.viewId)
  }

  // ── Navigator → workspace drag: reuse the external drop-hover path from the pin overlay ──
  const NAV_DRAG_THRESHOLD = 4

  function navDragPayload(viewId) {
    return { active: true, sourceGroup: null, tabIds: [viewId], activeTabId: viewId }
  }

  function onNavRowDown(ev, viewId, source) {
    const pt = pointOf(ev)
    const target = ev.currentTarget
    navDrag = {
      viewId,
      source,
      startX: pt.x,
      startY: pt.y,
      x: pt.x,
      y: pt.y,
      active: false,
      target,
      pointerId: ev.pointerId
    }
    setPointerCapture(target, ev.pointerId)
  }

  function onNavRowMove(ev) {
    if (!navDrag || !stageApi) return
    const pt = pointOf(ev)
    navDrag.x = pt.x
    navDrag.y = pt.y
    if (!navDrag.active) {
      const dx = pt.x - navDrag.startX
      const dy = pt.y - navDrag.startY
      if (Math.sqrt(dx * dx + dy * dy) < NAV_DRAG_THRESHOLD) return
      navDrag.active = true
    }
    stageApi.externalDragMove?.(pt.x, pt.y, navDragPayload(navDrag.viewId))
  }

  function onNavRowUp() {
    if (!navDrag) return
    const { target, pointerId, active, viewId, x, y, source } = navDrag
    releasePointerCapture(target, pointerId)
    navDrag = null
    if (!active) return
    // A drag also produces a click on release; don't activate the row.
    skipNextNavClick = true
    setTimeout(() => { skipNextNavClick = false }, 0)
    if (source === 'pinned') {
      handlePinDropToWorkspace(x, y, navDragPayload(viewId))
      return
    }
    const drop = stageApi?.externalDragEnd?.(x, y, navDragPayload(viewId))
    if (drop) moveNavigatorView(viewId, drop)
    else stageApi?.externalDragCancel?.()
  }

  function onNavRowCancel() {
    if (!navDrag) return
    const { target, pointerId, active } = navDrag
    releasePointerCapture(target, pointerId)
    navDrag = null
    if (active) stageApi?.externalDragCancel?.()
  }

  function moveNavigatorView(viewId, drop) {
    const loc = locateView(viewId)
    if (!loc) return
    handleCrossBoundaryDrop({
      tabIds: [viewId],
      activeTabId: viewId,
      sourceKind: loc.groupId ? 'group' : 'outer',
      sourceGroupId: loc.groupId ?? null,
      sourcePaneId: loc.paneId,
      targetKind: drop.targetKind,
      targetGroupId: drop.targetGroupId,
      targetPaneId: drop.targetPaneId,
      hoverKind: drop.hoverKind,
      side: drop.side,
      tabIndex: drop.tabIndex
    })
  }

  function selectPinnedView(viewId) {
    navSelectedId = viewId
    if (!pinOpen) togglePinOpen()
  }

  function handleAddTab(paneConfig, insertAt) {
    const fromIdx = paneConfig.activeTabIndex
    const newId = `v-${++seq}`
    const at = Number.isInteger(insertAt) ? Math.max(0, Math.min(insertAt, paneConfig.tabs.length)) : paneConfig.tabs.length
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    paneConfig.tabs.splice(at, 0, newId)
    paneConfig.activeTabIndex = at
    if (paneConfig.tabs.length > 1 && paneConfig.grouped === false) delete paneConfig.grouped
    config = { ...config }
    stageApi?.animateNewTab?.(paneConfig.id, fromIdx, at)
    return true
  }

  function handleInsertPaneAtGutter(resizerId) {
    const newId = `v-${++seq}`
    const result = insertPaneAtGutter(config, resizerId, newId)
    if (!result?.newViewId) return false
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    config = result.config
    return true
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
    if (!next.root) {
      config = { root: null }
      dropGroupLayouts([viewId])
      return
    }
    ensureTabGroupIds(next.root, prev)
    config = next
    dropGroupLayouts([viewId])
  }

  function applyClosePane(tabIds) {
    if (!tabIds || tabIds.length === 0) return
    stageApi?.captureBefore('pointer')
    const prev = config.root
    let next = config
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(next, tabIds[i])
      if (!res.root) {
        config = { root: null }
        dropGroupLayouts(tabIds)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, prev)
    config = next
    dropGroupLayouts(tabIds)
  }

  function handleClosePane(tabIds) {
    requestClosePane(tabIds, () => applyClosePane(tabIds))
  }

  function handlePinClosePane(tabIds) {
    requestClosePane(tabIds, () => applyPinClosePane(tabIds))
  }

  function handleConfirmClosePane() {
    const pending = pendingPaneClose
    pendingPaneClose = null
    pending?.apply?.()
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
    if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
    if (parentGroupId) {
      groupLayouts = { ...groupLayouts, [gid]: childLayout, [parentGroupId]: nextBase }
    } else {
      groupLayouts = { ...groupLayouts, [gid]: childLayout }
      config = nextBase
    }
  }

  function handlePinNewGroupTab(paneId, parentGroupId = null, directionHint = null) {
    const baseCfg = parentGroupId ? groupLayouts[parentGroupId] : pinConfig
    if (!baseCfg?.root) return
    const nextBase = cloneConfig(baseCfg)
    if (!nextBase.root) return
    const pane = findPaneById(nextBase.root, paneId)
    if (!pane) return
    let direction = directionHint
    if (direction !== 'horizontal' && direction !== 'vertical') {
      const solvedBase = computeLayoutRects(baseCfg.root, { width: 420, height: 320 }, HORIZON_METRICS)
      const target = solvedBase.paneList.find((p) => p.id === paneId)
      direction = target && target.h > target.w ? 'vertical' : 'horizontal'
    }
    groupSeq += 1
    const gid = `g-${++seq}`
    const leftId = `v-${++seq}`
    const rightId = `v-${++seq}`
    viewTitles = { ...viewTitles, [gid]: 'Group', [leftId]: `sub-${groupSeq}.ts`, [rightId]: `notes-${groupSeq}.md` }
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
    if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
    if (parentGroupId) {
      groupLayouts = { ...groupLayouts, [gid]: childLayout, [parentGroupId]: nextBase }
    } else {
      groupLayouts = { ...groupLayouts, [gid]: childLayout }
      pinConfig = nextBase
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
        closePin()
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
    if (dest.tabs.length > 1 && dest.grouped === false) delete dest.grouped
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

  function groupingSizeFor(paneId, api) {
    const rect = api?.getPaneRect?.(paneId)
    if (rect && rect.w > 0 && rect.h > 0) return { paneWidth: rect.w, paneHeight: rect.h }
    return { paneWidth: 1024, paneHeight: 620 }
  }

  function groupingLayoutFor(groupId, pin) {
    if (groupId) return groupLayouts[groupId] ?? null
    return pin ? pinConfig : config
  }

  function applyGroupingLayout(groupId, pin, next) {
    if (groupId) {
      groupLayouts = { ...groupLayouts, [groupId]: next }
      return
    }
    if (pin) pinConfig = next
    else config = next
  }

  function groupingOpts(paneId, api) {
    return {
      ...groupingSizeFor(paneId, api),
      gap: HORIZON_METRICS.gap,
      minPaneW: HORIZON_METRICS.minPaneW,
      minPaneH: HORIZON_METRICS.minPaneH,
    }
  }

  function handleUngroupTabs(paneId, groupId = null) {
    const api = pinOpen && pinStageApi ? pinStageApi : stageApi
    const layout = groupId
      ? groupingLayoutFor(groupId, false)
      : pinOpen && pinStageApi && findPaneById(pinConfig?.root, paneId)
        ? pinConfig
        : config
    if (!layout?.root) return
    const pane = findPaneById(layout.root, paneId)
    const next = togglePaneGrouping(layout, paneId, groupingOpts(paneId, api))
    if (!next) {
      if (pane && pane.tabs.length > 1) api?.triggerShake?.(paneId)
      return
    }
    api?.captureBefore?.('pointer')
    if (groupId) applyGroupingLayout(groupId, false, next)
    else if (layout === pinConfig) applyGroupingLayout(null, true, next)
    else applyGroupingLayout(null, false, next)
  }

  function handleTogglePaneGroup() {
    const api = pinOpen && pinStageApi ? pinStageApi : stageApi
    const target = api?.getFocusedGroupingPane?.() ?? {
      paneId: api?.getFocusedPaneId?.(),
      groupId: null,
    }
    if (!target?.paneId) return
    handleUngroupTabs(target.paneId, target.groupId ?? null)
  }

  function handleLeavePaneGroup() {
    const api = pinOpen && pinStageApi ? pinStageApi : stageApi
    const target = api?.getFocusedGroupingPane?.() ?? {
      paneId: api?.getFocusedPaneId?.(),
      groupId: null,
    }
    if (!target?.paneId) return
    const layout = target.groupId
      ? groupingLayoutFor(target.groupId, false)
      : pinOpen && pinStageApi && findPaneById(pinConfig?.root, target.paneId)
        ? pinConfig
        : config
    if (!layout?.root) return
    const next = leavePaneGroup(layout, target.paneId, groupingOpts(target.paneId, api))
    if (!next) {
      api?.triggerShake?.(target.paneId)
      return
    }
    api?.captureBefore?.('keyboard')
    if (target.groupId) applyGroupingLayout(target.groupId, false, next)
    else if (layout === pinConfig) applyGroupingLayout(null, true, next)
    else applyGroupingLayout(null, false, next)
  }

  function handleGroupPinView(groupId, paneId, viewId) {
    const gc = groupLayouts[groupId]
    if (!gc?.root || !viewId) return
    if (pendingUnpin) finishPendingUnpin()
    const sourceRect = pinSourceRect(paneId, viewId)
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
    if (grp.tabs.length > 1 && grp.grouped === false) delete grp.grouped
    pinConfig = nextPin
    if (!wasOpen) presentPinOpen(sourceRect)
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
    const baseTitles = startOverflow ? { ...INITIAL_TITLES, ...OVERFLOW_TITLES } : { ...INITIAL_TITLES }
    const baseIcons = startOverflow ? { ...INITIAL_ICONS, ...OVERFLOW_ICONS } : { ...INITIAL_ICONS }
    for (let i = DESK_COUNT; i < desks.length; i++) {
      Object.assign(baseTitles, generatedDeskTitles(i))
      Object.assign(baseIcons, generatedDeskIcons(i))
    }
    viewTitles = baseTitles
    viewIcons = baseIcons
    viewFavicons = { ...INITIAL_FAVICONS }
  }

  // ── Dynamic system-wide context menu ──
  function contextPoint(ev) {
    ev?.preventDefault?.()
    ev?.stopPropagation?.()
    return { x: ev?.clientX ?? 0, y: ev?.clientY ?? 0 }
  }

  function openContextMenuAt(x, y, title, items) {
    const rows = items.filter(Boolean)
    const width = 232
    let height = (title ? 28 : 0) + 10
    for (let i = 0; i < rows.length; i++) height += rows[i].separator ? 9 : 28
    const maxX = Math.max(6, rootSize.width - width - 6)
    const maxY = Math.max(6, rootSize.height - height - 6)
    contextMenu = {
      x: Math.round(Math.max(6, Math.min(maxX, x))),
      y: Math.round(Math.max(6, Math.min(maxY, y))),
      width,
      height,
      title: title || '',
      items: rows
    }
  }

  function closeContextMenu() {
    contextMenu = null
  }

  function runContextMenuItem(item) {
    if (!item || item.disabled || item.separator) return
    const fn = item.onSelect
    contextMenu = null
    fn?.()
  }

  function locateView(viewId) {
    if (config.root) {
      const grp = findTabGroupForViewId(config.root, viewId)
      if (grp) return { groupId: null, paneId: grp.id, tabId: viewId }
    }
    for (const gid of Object.keys(groupLayouts)) {
      const gcfg = groupLayouts[gid]
      if (!gcfg?.root) continue
      const grp = findTabGroupForViewId(gcfg.root, viewId)
      if (grp) return { groupId: gid, paneId: grp.id, tabId: viewId }
    }
    return null
  }

  function contextAddTab(groupId, pane) {
    if (!pane) return
    if (!groupId) {
      handleAddTab(pane)
      return
    }
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return
    const newId = `v-${++seq}`
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const next = cloneConfig(gcfg)
    const p = findPaneById(next.root, pane.id)
    if (!p) return
    p.tabs.push(newId)
    p.activeTabIndex = p.tabs.length - 1
    if (p.tabs.length > 1 && p.grouped === false) delete p.grouped
    ensureTabGroupIds(next.root, gcfg.root)
    handleGroupConfigChange(groupId, next)
  }

  function contextCloseTab(groupId, tabId) {
    if (!tabId) return
    if (!groupId) {
      handleCloseTab(tabId)
      return
    }
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return
    const next = removeViewFromLayout(gcfg, tabId)
    if (!next.root) {
      handleGroupClose(groupId)
      return
    }
    ensureTabGroupIds(next.root, gcfg.root)
    handleGroupConfigChange(groupId, next)
  }

  function contextClosePane(groupId, tabIds) {
    if (!tabIds || tabIds.length === 0) return
    if (!groupId) {
      handleClosePane(tabIds)
      return
    }
    requestClosePane(tabIds, () => {
      let next = cloneConfig(groupLayouts[groupId])
      if (!next?.root) return
      const prev = next.root
      for (let i = 0; i < tabIds.length; i++) {
        const res = removeViewFromLayout(next, tabIds[i])
        if (!res.root) {
          handleGroupClose(groupId)
          return
        }
        next = res
      }
      ensureTabGroupIds(next.root, prev)
      handleGroupConfigChange(groupId, next)
    })
  }

  function contextCloseOtherTabs(groupId, tabId, pane) {
    if (!pane) return
    const others = pane.tabs.filter((t) => t !== tabId)
    if (others.length === 0) return
    if (!groupId) {
      stageApi?.captureBefore('pointer')
      let next = config
      for (let i = 0; i < others.length; i++) {
        const res = removeViewFromLayout(next, others[i])
        if (!res.root) {
          config = { root: null }
          dropGroupLayouts(others)
          return
        }
        next = res
      }
      ensureTabGroupIds(next.root, config.root)
      config = next
      dropGroupLayouts(others)
      return
    }
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return
    let next = cloneConfig(gcfg)
    for (let i = 0; i < others.length; i++) {
      const res = removeViewFromLayout(next, others[i])
      if (!res.root) {
        handleGroupClose(groupId)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, gcfg.root)
    handleGroupConfigChange(groupId, next)
  }

  function reloadHost() {
    stageApi?.reloadHost?.()
  }

  function reloadMenuItem() {
    if (!stageApi?.canReloadHost?.()) return null
    return { id: 'ctx-reload', label: 'Reload', icon: 'refresh-cw', hint: 'Alt+R', onSelect: reloadHost }
  }

  function contextWorkspaceMenu(ev) {
    const pt = contextPoint(ev)
    const wsName = wsLabel(activeDesk)
    openContextMenuAt(pt.x, pt.y, wsName, [
      {
        id: 'ctx-ws-reset',
        label: hasPanes ? 'Reset Workspace' : 'Open Default Layout',
        icon: 'maximize',
        onSelect: reset
      },
      { id: 'ctx-ws-rename', label: 'Rename Workspace', icon: 'edit', onSelect: () => beginRenameDesk(activeDesk) },
      {
        id: 'ctx-ws-icon',
        label: 'Choose Icon',
        icon: deskIcons[activeDesk],
        onSelect: () => {
          settingsOpen = true
        }
      },
      { separator: true, id: 'sep-ws-1' },
      reloadMenuItem(),
      { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => { settingsOpen = true } }
    ])
  }

  function contextWorkspaceTabMenu(ev, di) {
    const pt = contextPoint(ev)
    const active = activeDesk === di
    openContextMenuAt(pt.x, pt.y, wsLabel(di), [
      {
        id: 'ctx-ws-switch',
        label: active ? 'Active Workspace' : 'Switch to Workspace',
        icon: active ? 'check' : undefined,
        disabled: active,
        onSelect: () => switchDesk(di)
      },
      { id: 'ctx-ws-rename', label: 'Rename Workspace', icon: 'edit', onSelect: () => beginRenameDesk(di) },
      {
        id: 'ctx-ws-icon',
        label: 'Choose Icon',
        icon: deskIcons[di],
        onSelect: () => {
          if (di !== activeDesk) switchDesk(di)
          settingsOpen = true
        }
      },
      { separator: true, id: 'sep-ws-tab' },
      {
        id: 'ctx-ws-reset',
        label: 'Reset Workspace',
        icon: 'maximize',
        onSelect: () => {
          if (di !== activeDesk) switchDesk(di)
          reset()
        }
      },
      { separator: true, id: 'sep-ws-tab-reload' },
      reloadMenuItem()
    ])
  }

  function contextRegionMenu(ev, region) {
    const pt = contextPoint(ev)
    if (region === 'navigator') {
      openContextMenuAt(pt.x, pt.y, 'Navigator', [
        { id: 'ctx-nav-hide', label: 'Hide Navigator', icon: 'panel-left', onSelect: () => toggleSidebar('left') },
        { id: 'ctx-nav-inspector', label: 'Toggle Inspector', icon: 'panel-right', onSelect: () => toggleSidebar('right') },
        { separator: true, id: 'sep-nav' },
        { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => { settingsOpen = true } }
      ])
      return
    }
    if (region === 'inspector') {
      openContextMenuAt(pt.x, pt.y, 'Inspector', [
        { id: 'ctx-inspector-hide', label: 'Hide Inspector', icon: 'panel-right', onSelect: () => toggleSidebar('right') },
        { id: 'ctx-inspector-nav', label: 'Toggle Navigator', icon: 'panel-left', onSelect: () => toggleSidebar('left') },
        { separator: true, id: 'sep-inspect' },
        { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => { settingsOpen = true } }
      ])
      return
    }
    if (region === 'top') {
      openContextMenuAt(pt.x, pt.y, 'Status bar', [
        { id: 'ctx-top-nav', label: leftOpen ? 'Hide Navigator' : 'Show Navigator', icon: 'panel-left', onSelect: () => toggleSidebar('left') },
        { id: 'ctx-top-inspector', label: rightOpen ? 'Hide Inspector' : 'Show Inspector', icon: 'panel-right', onSelect: () => toggleSidebar('right') },
        { separator: true, id: 'sep-top-1' },
        {
          id: 'ctx-top-look',
          label: `Look: ${isGlass ? 'Glass' : 'Solid'}`,
          icon: 'layers',
          onSelect: cycleMaterial
        },
        { id: 'ctx-top-rim', label: `Rim: ${rim === 'lit' ? 'Lit' : 'Hairline'}`, icon: 'sliders', onSelect: cycleRim },
        {
          id: 'ctx-top-collapse',
          label: 'Collapse inactive tabs',
          icon: collapseInactiveTabs ? 'check' : undefined,
          onSelect: () => {
            collapseInactiveTabs = !collapseInactiveTabs
          }
        },
        {
          id: 'ctx-top-collapse-all',
          label: 'All tabs as icons',
          icon: collapseAllTabs ? 'check' : undefined,
          onSelect: () => {
            collapseAllTabs = !collapseAllTabs
          }
        },
        { separator: true, id: 'sep-top-2' },
        reloadMenuItem(),
        { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => { settingsOpen = true } }
      ])
      return
    }
    openContextMenuAt(pt.x, pt.y, 'Workspace bar', [
      { id: 'ctx-bottom-rename', label: 'Rename Workspace', icon: 'edit', onSelect: () => beginRenameDesk(activeDesk) },
      { id: 'ctx-bottom-icon', label: 'Choose Icon', icon: deskIcons[activeDesk], onSelect: () => { settingsOpen = true } },
      { id: 'ctx-bottom-reset', label: hasPanes ? 'Reset Workspace' : 'Open Default Layout', icon: 'maximize', onSelect: reset },
      { separator: true, id: 'sep-bottom' },
      reloadMenuItem(),
      { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => { settingsOpen = true } }
    ])
  }

  function contextNavViewMenu(ev, viewId) {
    const pt = contextPoint(ev)
    const loc = locateView(viewId)
    openContextMenuAt(pt.x, pt.y, viewTitles[viewId] ?? viewId, [
      { id: 'ctx-nav-open', label: 'Open View', icon: 'panel-right', onSelect: () => activateViewFromNav(viewId) },
      loc
        ? {
            id: 'ctx-nav-pin',
            label: 'Pin Tab',
            icon: 'pin',
            onSelect: () => pinNavView(viewId)
          }
        : null,
      loc
        ? {
            id: 'ctx-nav-close',
            label: 'Close Tab',
            icon: 'x',
            danger: true,
            onSelect: () => {
              if (loc.groupId) contextCloseTab(loc.groupId, viewId)
              else handleCloseTab(viewId)
            }
          }
        : null
    ])
  }

  function contextGroupNavMenu(ev, node) {
    const pt = contextPoint(ev)
    openContextMenuAt(pt.x, pt.y, node.label, [
      {
        id: 'ctx-nav-group-toggle',
        label: node.collapsed ? 'Expand Group' : 'Collapse Group',
        icon: node.collapsed ? 'chevron-right' : 'chevron-down',
        onSelect: () => toggleNav(node.id)
      },
      { id: 'ctx-nav-group-open', label: 'Show in Stage', icon: 'layers', onSelect: () => activateViewFromNav(node.viewId) }
    ])
  }

  function contextPinnedNavMenu(ev, viewId) {
    const pt = contextPoint(ev)
    const grp = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    openContextMenuAt(pt.x, pt.y, viewTitles[viewId] ?? viewId, [
      { id: 'ctx-pinned-open', label: 'Open Pinned Dialog', icon: 'pin', onSelect: () => selectPinnedView(viewId) },
      grp
        ? {
            id: 'ctx-pinned-unpin',
            label: 'Unpin to Workspace',
            icon: 'pin-off',
            onSelect: () => unpinNavView(viewId)
          }
        : null,
      {
        id: 'ctx-pinned-close',
        label: 'Close Tab',
        icon: 'x',
        danger: true,
        onSelect: () => handlePinCloseTab(viewId)
      }
    ])
  }

  function togglePaneFullscreenInMenu(info, viewId) {
    if (!viewId) return
    if (info.groupId) {
      const gcfg = groupLayouts[info.groupId]
      if (!gcfg?.root) return
      handleGroupConfigChange(info.groupId, toggleMaximizedView(gcfg, viewId, 'pane'))
      return
    }
    if (info.scope === 'pin') {
      if (!pinConfig?.root) return
      pinStageApi?.captureBefore?.('pointer')
      pinConfig = toggleMaximizedView(pinConfig, viewId, 'pane')
      return
    }
    if (!config?.root) return
    stageApi?.captureBefore?.('pointer')
    config = toggleMaximizedView(config, viewId, 'pane')
  }

  function paneFullscreenMenuItem(info, cfg, viewId) {
    if (!viewId) return null
    const active = Boolean(cfg && isMaximizedForView(cfg, viewId, 'pane'))
    return {
      id: 'ctx-pane-fullscreen',
      label: active ? 'Exit pane fullscreen' : 'Pane fullscreen',
      icon: active ? 'minimize' : 'maximize',
      onSelect: () => togglePaneFullscreenInMenu(info, viewId)
    }
  }

  function handleStageContextMenu(info) {
    if (!info) return
    if (info.region === 'workspace') {
      contextWorkspaceMenu(info)
      return
    }
    if (info.scope === 'pin') {
      const pinMenuCfg = info.groupId ? groupLayouts[info.groupId] : pinConfig
      const pinMenuPane = pinMenuCfg?.root ? findPaneById(pinMenuCfg.root, info.paneId) : null
      const pane = pinConfig?.root ? findPaneById(pinConfig.root, info.paneId) : null
      const activeTabId = pinMenuPane ? pinMenuPane.tabs[pinMenuPane.activeTabIndex] : null
      if (info.region === 'tab' && info.tabId) {
        openContextMenuAt(info.x, info.y, viewTitles[info.tabId] ?? info.tabId, [
          {
            id: 'ctx-pin-unpin',
            label: 'Unpin to Workspace',
            icon: 'pin-off',
            onSelect: () => handleUnpinActiveTab(info.paneId, info.tabId)
          },
          paneFullscreenMenuItem(info, pinMenuCfg, info.tabId),
          {
            id: 'ctx-pin-close-tab',
            label: 'Close Tab',
            icon: 'x',
            danger: true,
            onSelect: () => handlePinCloseTab(info.tabId)
          },
          { separator: true, id: 'sep-pin-tab' },
          { id: 'ctx-pin-new-tab', label: 'New Tab', icon: 'plus', disabled: !pane, onSelect: () => handlePinAddTab(pane) }
        ])
        return
      }
      if (!pane) return
      openContextMenuAt(info.x, info.y, 'Tab settings', [
        { id: 'ctx-pin-new-tab', label: 'New Tab', icon: 'plus', onSelect: () => handlePinAddTab(pane) },
        {
          id: 'ctx-pin-collapse',
          label: 'Collapse inactive tabs',
          icon: collapseInactiveTabs ? 'check' : undefined,
          onSelect: () => {
            collapseInactiveTabs = !collapseInactiveTabs
          }
        },
        {
          id: 'ctx-pin-collapse-all',
          label: 'All tabs as icons',
          icon: collapseAllTabs ? 'check' : undefined,
          onSelect: () => {
            collapseAllTabs = !collapseAllTabs
          }
        },
        { separator: true, id: 'sep-pin-bar' },
        {
          id: 'ctx-pin-pin-active',
          label: 'Unpin Active Tab',
          icon: 'pin-off',
          disabled: !activeTabId,
          onSelect: () => handleUnpinActiveTab(info.paneId, activeTabId)
        },
        paneFullscreenMenuItem(info, pinMenuCfg, activeTabId),
        {
          id: 'ctx-pin-close-pane',
          label: 'Close Pane',
          icon: 'x',
          danger: true,
          onSelect: () => handlePinClosePane([...pane.tabs])
        }
      ])
      return
    }

    const cfg = info.groupId ? groupLayouts[info.groupId] : config
    const pane = cfg?.root ? findPaneById(cfg.root, info.paneId) : null
    if (!pane) {
      contextWorkspaceMenu(info)
      return
    }
    const activeTabId = pane.tabs[pane.activeTabIndex]
    if (info.region === 'tab' && info.tabId) {
      openContextMenuAt(info.x, info.y, viewTitles[info.tabId] ?? info.tabId, [
        {
          id: 'ctx-pin-tab',
          label: 'Pin Tab',
          icon: 'pin',
          onSelect: () => {
            if (info.groupId) handleGroupPinView(info.groupId, info.paneId, info.tabId)
            else handlePinActiveTab(info.paneId, info.tabId)
          }
        },
        paneFullscreenMenuItem(info, cfg, info.tabId),
        {
          id: 'ctx-close-tab',
          label: 'Close Tab',
          icon: 'x',
          danger: true,
          onSelect: () => contextCloseTab(info.groupId, info.tabId)
        },
        {
          id: 'ctx-close-other-tabs',
          label: 'Close Other Tabs',
          icon: 'trash',
          disabled: pane.tabs.length < 2,
          onSelect: () => contextCloseOtherTabs(info.groupId, info.tabId, pane)
        },
        { separator: true, id: 'sep-tab' },
        { id: 'ctx-new-tab', label: 'New Tab', icon: 'plus', onSelect: () => contextAddTab(info.groupId, pane) },
        {
          id: 'ctx-new-group',
          label: 'New Group Tab',
          icon: 'layers',
          onSelect: () => handleNewGroupTab(info.paneId, info.groupId, null)
        },
        {
          id: 'ctx-toggle-group',
          label: isPaneGrouped(pane) ? (pane.tabs.length > 1 ? 'Ungroup Tabs' : 'Ungroup Pane') : 'Group Pane',
          icon: 'layers',
          onSelect: () => handleUngroupTabs(info.paneId, info.groupId ?? null)
        }
      ])
      return
    }

    openContextMenuAt(info.x, info.y, 'Tab settings', [
      { id: 'ctx-new-tab', label: 'New Tab', icon: 'plus', onSelect: () => contextAddTab(info.groupId, pane) },
      {
        id: 'ctx-toggle-group-bar',
        label: isPaneGrouped(pane) ? (pane.tabs.length > 1 ? 'Ungroup Tabs' : 'Ungroup Pane') : 'Group Pane',
        icon: 'layers',
        onSelect: () => handleUngroupTabs(info.paneId, info.groupId ?? null)
      },
      {
        id: 'ctx-new-group',
        label: 'New Group Tab',
        icon: 'layers',
        onSelect: () => handleNewGroupTab(info.paneId, info.groupId, null)
      },
      {
        id: 'ctx-pin-active',
        label: 'Pin Active Tab',
        icon: 'pin',
        disabled: !activeTabId,
        onSelect: () => {
          if (info.groupId) handleGroupPinView(info.groupId, info.paneId, activeTabId)
          else handlePinActiveTab(info.paneId, activeTabId)
        }
      },
      { separator: true, id: 'sep-bar-1' },
      {
        id: 'ctx-split-right',
        label: 'Split Right',
        icon: 'panel-right',
        disabled: !activeTabId,
        onSelect: () => {
          if (info.groupId) handleGroupSplitView(info.groupId, activeTabId, 'right')
          else handleSplitPane(activeTabId, 'right')
        }
      },
      {
        id: 'ctx-split-down',
        label: 'Split Down',
        icon: 'panel-left',
        disabled: !activeTabId,
        onSelect: () => {
          if (info.groupId) handleGroupSplitView(info.groupId, activeTabId, 'down')
          else handleSplitPane(activeTabId, 'down')
        }
      },
      paneFullscreenMenuItem(info, cfg, activeTabId),
      { separator: true, id: 'sep-bar-2' },
      {
        id: 'ctx-collapse-tabs',
        label: 'Collapse inactive tabs',
        icon: collapseInactiveTabs ? 'check' : undefined,
        onSelect: () => {
          collapseInactiveTabs = !collapseInactiveTabs
        }
      },
      {
        id: 'ctx-collapse-all-tabs',
        label: 'All tabs as icons',
        icon: collapseAllTabs ? 'check' : undefined,
        onSelect: () => {
          collapseAllTabs = !collapseAllTabs
        }
      },
      {
        id: 'ctx-close-pane',
        label: 'Close Pane',
        icon: 'x',
        danger: true,
        onSelect: () => contextClosePane(info.groupId, [...pane.tabs])
      }
    ])
  }
</script>

<!-- L0 root pane: darkest surface / wallpaper bed; top status strip, L1 workspace, bottom docks/actions bar -->
<box
  {@attach attachRoot}
  objectName="horizon-root"
  class={`relative flex flex-row w-full h-full pt-[6px] pb-[6px] pl-[6px] pr-[6px] bg-[${HL.layer0}] overflow-hidden`}
  oncontextmenu={(ev) => contextWorkspaceMenu(ev)}>
  <text objectName="formula-probe-snappy" class="absolute w-0 h-0 opacity-0 pointer-events-none">{formulaProbeSnappy.toFixed(6)}</text>
  <text objectName="formula-probe-duration" class="absolute w-0 h-0 opacity-0 pointer-events-none">{String(tabMotion.durationMs)}</text>
  <box
    objectName="formula-cmd"
    tabindex={0}
    class="absolute left-0 top-0 w-px h-px opacity-0"
    onkeydown={onFormulaCmdKey}></box>
  {#if isGlass}
    <image
      objectName="wallpaper"
      src={wallpaperSrc}
      x={0}
      y={0}
      width={rootSize.width}
      height={rootSize.height}
      class="absolute object-cover pointer-events-none" />
  {/if}

  <!-- Workbench wrapper: lens rail frames top bar, navigator, and stage; right sidebar stays outside. -->
  <box objectName="workbench-shell" class="relative flex flex-row flex-1 min-h-0 min-w-0">
    <box
      objectName="shell-rail"
      aria-label="Lenses"
      class={`relative flex flex-col items-center gap-1 shrink-0 h-full w-10 pr-[6px] pb-1 pt-[${railTopInset}px]`}>
      <button
        objectName="rail-agent"
        aria-label="Agent lens"
        aria-current={activeLens === 'agent' ? 'page' : undefined}
        class={`relative flex items-center justify-center w-8 h-8 rounded-[7px] border shrink-0 ${activeLens === 'agent'
          ? isGlass
            ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.tabActiveBg}]`
            : 'border-[var(--hl-frame)]/55 bg-[var(--hl-tab-active-bg)]'
          : `border-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}`}
        onclick={() => selectLens('agent')}>
        {#if activeLens === 'agent'}
          <box class="absolute left-[-4px] top-[7px] w-[2px] h-[18px] rounded-full bg-[var(--hl-accent)]" />
        {/if}
        <icon
          name={AGENT_LENS.icon}
          class={`w-3.5 h-3.5 shrink-0 ${activeLens === 'agent' ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`} />
      </button>
      <box class="w-5 h-px shrink-0 my-[2px] bg-[var(--hl-frame)]/45" />
      {#each lenses as lens (lens.id)}
        <button
          objectName={`rail-${lens.id}`}
          aria-label={`${lens.label} lens`}
          aria-current={activeLens === lens.id ? 'page' : undefined}
          class={`relative flex items-center justify-center w-8 h-8 rounded-[7px] border shrink-0 ${activeLens === lens.id
            ? isGlass
              ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.tabActiveBg}]`
              : 'border-[var(--hl-frame)]/55 bg-[var(--hl-tab-active-bg)]'
            : `border-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}`}
          onclick={() => selectLens(lens.id)}>
          {#if activeLens === lens.id}
            <box class="absolute left-[-4px] top-[7px] w-[2px] h-[18px] rounded-full bg-[var(--hl-accent)]" />
          {/if}
          <icon
            name={lens.icon}
            class={`w-3.5 h-3.5 shrink-0 ${activeLens === lens.id ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`} />
        </button>
      {/each}
      <button
        objectName="rail-new-lens"
        aria-label="New lens"
        class={`flex items-center justify-center w-8 h-8 rounded-[7px] border border-transparent shrink-0 ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={createCustomLens}>
        <icon name="plus" class="w-3.5 h-3.5 shrink-0 text-[var(--hl-muted)]" />
      </button>
      <box class="flex-1 min-h-0" />
    </box>
    <box
      objectName="workbench-main"
      class="relative flex flex-col flex-1 min-h-0 min-w-0 gap-[6px]">
      <!-- Top workspace bar (logo, navigator toggle, workspace tabs, stats, settings, inspector toggle) -->
      <box
        objectName="telemetry-bar"
    class={`relative flex flex-row items-center gap-1 h-6 min-h-[24px] shrink-0 pl-1 pr-[6px] min-w-0 cursor-default ${titlebarBarClass}`}
    oncontextmenu={(ev) => contextRegionMenu(ev, 'bottom')}
    onpointerdown={titlebarPointerDown}
    onpointermove={titlebarPointerMove}
    onpointerup={titlebarPointerUp}
    onpointercancel={titlebarPointerUp}
    ondblclick={titlebarDoubleClick}>
    {#if !inTitlebar}
      <box objectName="turtle-logo" aria-label="Turtle Labs" class="flex items-center justify-center w-6 h-6 shrink-0">
        <image objectName="turtle-logo-image" src={TURTLE_MARK_SRC} class="w-4 h-4 shrink-0" />
      </box>
    {/if}
    <button
      {@attach attachSidebarToggle('left')}
      objectName="btn-sidebar-left"
      aria-label="Toggle navigator sidebar"
      class={`${ghostToggleClass} ${leftOpen ? (isGlass ? 'bg-[var(--hl-fg)]/10' : 'bg-[var(--hl-layer3hover)]') : ''}`}
      onclick={() => toggleSidebar('left')}>
      <icon name="panel-left" class={`w-3 h-3 ${leftOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
    </button>
    <box
      {@attach attachWorkspaceStrip}
      objectName="workspace-strip"
      class="relative flex flex-row items-center gap-1 h-6 shrink min-w-0 overflow-x-auto scrollbar-none">
      {#if wsPillRect}
        <box
          objectName="workspace-active-pill"
          x={wsPillRect.x}
          y={wsPillRect.y}
          width={wsPillRect.w}
          height={wsPillRect.h}
          class={`absolute z-0 pointer-events-none rounded border ${isGlass ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.tabActiveBg}]` : 'border-[var(--hl-frame)] bg-[var(--hl-tab-active-bg)]'}`} />
      {/if}
      {#each desks as _desk, di (di)}
        {@const activeWs = activeDesk === di}
        {@const renaming = wsRenaming === di}
        {@const wsCollapsed = collapseInactiveTabs && !activeWs && !renaming}
        {@const wsFlip = wsFlipDx.get(di) ?? 0}
        {@const enter = wsEntering.get(di)}
        {@const wsIsEntering = Boolean(enter)}
        {@const enterEased = enter ? (enter.eased ?? 0) : 1}
        {@const enterScale = TAB_ENTER_SCALE + (1 - TAB_ENTER_SCALE) * enterEased}
        {@const enterTx = -TAB_ENTER_OFFSET_PX + TAB_ENTER_OFFSET_PX * enterEased}
        {@const wsTransform = wsIsEntering
          ? `translate-x-[${enterTx.toFixed(2)}px] zoom-[${enterScale.toFixed(3)}]`
          : wsFlip !== 0
            ? `translate-x-[${wsFlip}px]`
            : `transition duration-${effectiveHoverMs} ease-out`}
        {@const wsFadePct = wsIsEntering ? Math.round(enterEased * 100) : 100}
        {@const wsRest = isGlass
          ? `bg-transparent border-[${HL_GLASS.borderSubtle}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
          : 'bg-transparent border-[var(--hl-frame)]/35 hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}
        <button
          {@attach attachWorkspaceButton(di)}
          objectName={`ws-btn-${di + 1}`}
          aria-label={wsLabel(di)}
          aria-pressed={activeWs}
          class={`group relative z-1 flex flex-row items-center ${mobileShell ? 'h-8 min-w-8' : 'h-6'} shrink-0 rounded border cursor-pointer overflow-hidden ${wsCollapsed ? 'justify-center gap-0 px-0 w-6' : 'gap-[6px] px-2 max-w-[168px]'} ${activeWs ? 'bg-transparent border-transparent' : wsRest} ${wsTransform} ${wsIsEntering ? '' : 'scale-100'} opacity-${wsFadePct}`}
          onclick={() => { if (!renaming) switchDesk(di) }}
          ondblclick={() => beginRenameDesk(di)}
          oncontextmenu={(ev) => contextWorkspaceTabMenu(ev, di)}>
          <icon name={deskIcons[di]} class="w-3 h-3 shrink-0 text-[var(--hl-accent)]" />
          {#if renaming}
            <Input
              bind:ref={wsRenameInputEl}
              objectName="ws-rename-input"
              bind:value={wsRenameDraft}
              placeholder={`Workspace ${di + 1}`}
              onblur={() => commitRenameDesk()}
              onkeydown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault?.()
                  commitRenameDesk()
                } else if (ev.key === 'Escape') {
                  ev.preventDefault?.()
                  cancelRenameDesk()
                }
              }}
              class={`h-6 w-[88px] text-[11px] px-1.5 rounded text-[var(--hl-fg)] placeholder-[var(--hl-muted)] ${isGlass ? `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-layer3muted)] border-[var(--hl-frame)]/35'}`} />
          {:else if !wsCollapsed}
            <text class={`text-[11px] font-medium ${activeWs ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'}`}>{wsLabel(di)}</text>
          {/if}
        </button>
      {/each}
      <button
        objectName="ws-add"
        aria-label="New workspace"
        class={`group relative z-1 flex items-center justify-center ${mobileShell ? 'h-8 w-8' : 'h-6 w-6'} shrink-0 rounded border border-transparent bg-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}`}
        onclick={(ev) => { ev.stopPropagation?.(); addWorkspace() }}>
        <icon name="plus" class="w-3 h-3 text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]" />
      </button>
    </box>
    <box objectName="top-bar-fill" class="flex-1 min-w-0 h-full cursor-default" />
    <box objectName="top-stats" class="flex flex-row items-center gap-1 shrink-0" visible={!mobileShell && !hideStats}>
      {#if !mobileShell && !hideStats}
        <box objectName="fps-stats" class="flex flex-row items-center gap-1 shrink-0">
          <box objectName="stat-fps" class={statChipClass}>
            <icon objectName="stat-fps-icon" name="activity" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
            <text class="text-[11px] font-mono text-[var(--hl-muted)]" objectName="fps-value">{`${fpsStats.fps} fps`}</text>
          </box>
          <box objectName="stat-frame-ms" class={statChipClass}>
            <icon objectName="stat-frame-ms-icon" name="timer" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
            <text class="text-[11px] font-mono text-[var(--hl-muted)]" objectName="frame-ms">{`${fpsStats.frameMs.toFixed(1)} ms`}</text>
          </box>
        </box>
        <box objectName="stat-leaf-views" class={statChipClass}>
          <icon objectName="stat-leaf-views-icon" name="layers" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]">{`Leaf views: ${summary.tabs} · Max mount: 1`}</text>
        </box>
        <box objectName="stat-panes" class={statChipClass}>
          <icon objectName="stat-panes-icon" name="panels-top-left" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]" objectName="pane-count">{`${summary.count} panes`}</text>
        </box>
        <box objectName="stat-tabs" class={statChipClass}>
          <icon objectName="stat-tabs-icon" name="file" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]" objectName="tab-count">{`${summary.tabs} tabs`}</text>
        </box>
        <box objectName="stat-root-ratio" class={statChipClass}>
          <icon objectName="stat-root-ratio-icon" name="columns-2" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]" objectName="root-split-ratio">{`${summary.rootRatio}`}</text>
        </box>
      {/if}
    </box>
    <button
      objectName="btn-settings"
      aria-label="Settings"
      class={`${ghostToggleClass} ${settingsOpen ? (isGlass ? 'bg-[var(--hl-fg)]/10' : 'bg-[var(--hl-layer3hover)]') : ''}`}
      onclick={() => (settingsOpen = !settingsOpen)}>
      <icon name="settings" class={`w-3 h-3 ${settingsOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
    </button>
    <button
      {@attach attachSidebarToggle('right')}
      objectName="btn-sidebar-right"
      aria-label="Toggle inspector sidebar"
      class={`${ghostToggleClass} ${rightOpen ? (isGlass ? 'bg-[var(--hl-fg)]/10' : 'bg-[var(--hl-layer3hover)]') : ''}`}
      onclick={() => toggleSidebar('right')}>
      <icon name="panel-right" class={`w-3 h-3 ${rightOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
    </button>
  </box>
  <!-- Middle row: [Lens sidebar] [Workspace area] -->
  <box class="relative flex flex-row flex-1 min-h-0 min-w-0 w-full">
    {#if leftOpen || leftW > 0.5}
      <box objectName="sidebar-left-slot" class={`relative shrink-0 h-full ${compactShell ? 'overflow-visible z-50' : 'overflow-hidden'}`} width={compactShell ? 0 : leftW}>
      <box
        {@attach attachSidebar('left')}
        objectName="sidebar-left"
        tabindex={0}
        width={leftPanelW}
        class={`absolute left-0 top-0 h-full flex flex-col rounded-[10px] overflow-hidden z-40 ${sidebarLook}`}
        oncontextmenu={(ev) => contextRegionMenu(ev, 'navigator')}>
        {#if isGlass}
          <image
            objectName="sidebar-left-blur"
            src={wallpaperSrc}
            x={-leftRect.x}
            y={-leftRect.y}
            width={rootSize.width}
            height={rootSize.height}
            class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
          <box class={`absolute pointer-events-none rounded-[10px] bg-[${HL_GLASS.layer1}]`} x={0} y={0} width={leftRect.w} height={leftRect.h} />
          <box class={`absolute pointer-events-none rounded-[10px] border border-[${HL_GLASS.borderLayer1}]`} x={0} y={0} width={leftRect.w} height={leftRect.h} />
        {/if}
        <box width={leftPanelW} class="relative flex flex-col h-full overflow-hidden">
          {#if activeLens === 'workbench'}
          <!-- Search is the top of the pane: no Navigator header above it; matches tab-row inset and height. -->
          <box class="flex flex-row items-center px-[6px] h-9 shrink-0">
            <box class="relative flex flex-row flex-1 min-w-0">
              <icon objectName="nav-search-icon" name="search" class="absolute left-2 top-[6px] w-3 h-3 text-[var(--hl-muted)] pointer-events-none" />
              <Input
                objectName="nav-search"
                bind:value={navSearch}
                placeholder="Search navigator..."
                class={`h-6 w-full text-xs rounded pl-7 pr-2 text-[var(--hl-fg)] placeholder-[var(--hl-muted)] ${isGlass ? `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-layer3muted)] border-[var(--hl-frame)]/35'}`} />
            </box>
          </box>
          <scroll class="flex flex-col flex-1 min-h-0 px-[6px] pb-2 scrollbar-none">
            <box objectName="nav-pinned-section" class="flex flex-col">
              <box class="flex flex-row items-center justify-between px-1 h-5 shrink-0">
                <box class="flex flex-row items-center gap-1.5 min-w-0">
                  <icon objectName="nav-pinned-icon" name="pin" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
                  <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">Pinned</text>
                </box>
                <text class="text-[10px] text-[var(--hl-muted)]">{`${pinnedNavRows.length}`}</text>
              </box>
              {#if pinnedNavRows.length === 0}
                <text class="px-2 text-[11px] text-[var(--hl-muted)]">Nothing pinned</text>
              {:else}
                {#each pinnedNavRows as row (row.viewId)}
                  {@const navActive = navSelectedId === row.viewId}
                  <box
                    objectName={`nav-row-${row.viewId}`}
                    class={`group flex flex-row items-center w-full h-7 shrink-0 rounded border ${navActive ? `border-[${isGlass ? HL_GLASS.borderHover : 'var(--hl-frame)'}] bg-[${isGlass ? HL_GLASS.tabActiveBg : HL.tabActiveBg}]` : `border-transparent ${sideHoverLook}`}`}>
                    <button
                      objectName={`nav-pin-view-${row.viewId}`}
                      aria-label={row.label}
                      class="flex flex-row items-center gap-2 flex-1 min-w-0 h-full px-[6px] bg-transparent cursor-grab"
                      onclick={() => {
                        if (skipNextNavClick) return
                        selectPinnedView(row.viewId)
                      }}
                      onpointerdown={(ev) => onNavRowDown(ev, row.viewId, 'pinned')}
                      onpointermove={onNavRowMove}
                      onpointerup={onNavRowUp}
                      onpointercancel={onNavRowCancel}
                      oncontextmenu={(ev) => contextPinnedNavMenu(ev, row.viewId)}>
                      <icon name="pin" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
                      <text class={`text-xs truncate ${navActive ? 'text-[var(--hl-fg)] font-medium' : 'text-[var(--hl-muted)]'}`}>{row.label}</text>
                    </button>
                    <button
                      objectName={`nav-more-${row.viewId}`}
                      aria-label={`Actions for ${row.label}`}
                      class={`flex items-center justify-center w-5 h-full rounded shrink-0 bg-transparent ${navActionsLook(row.viewId)}`}
                      onfocus={() => navReveal(row.viewId)}
                      onblur={() => navHideReveal(row.viewId)}
                      onclick={(ev) => contextPinnedNavMenu(ev, row.viewId)}>
                      <icon name="more-horizontal" class="w-3 h-3 text-[var(--hl-muted)]" />
                    </button>
                  </box>
                {/each}
              {/if}
            </box>
            <box class={`h-px mx-1 my-1 shrink-0 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
            {#each navRows as node (node.id)}
              {#if node.kind === 'pane'}
                <box class={`flex flex-col ${navSectionBg(node)}`}>
                  <box class="flex flex-row items-center justify-between px-1 h-5 shrink-0">
                    <button objectName={`nav-toggle-${node.id}`} class="flex flex-row items-center gap-1" onclick={() => toggleNav(node.id)}>
                      <icon name={node.collapsed ? 'chevron-right' : 'chevron-down'} class="w-2.5 h-2.5 text-[var(--hl-muted)]" />
                      <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">{node.label}</text>
                    </button>
                    {#if node.collapsed}
                      <text class="text-[10px] text-[var(--hl-muted)]">{`${node.tabs}`}</text>
                    {/if}
                  </box>
                </box>
              {:else}
                {@const navActive = navSelectedId === node.viewId}
                <box class={`w-full shrink-0 ${navSectionBg(node)}`}>
                  <box
                    objectName={`nav-row-${node.viewId}`}
                    class={`group flex flex-row items-center w-full h-7 shrink-0 rounded border ${navActive ? `border-[${isGlass ? HL_GLASS.borderHover : 'var(--hl-frame)'}] bg-[${isGlass ? HL_GLASS.tabActiveBg : HL.tabActiveBg}]` : `border-transparent ${sideHoverLook}`}`}>
                  <button
                    objectName={node.kind === 'group' ? `nav-group-${node.viewId}` : `nav-view-${node.viewId}`}
                    aria-label={node.label}
                    class="flex flex-row items-center gap-1.5 flex-1 min-w-0 h-full px-[6px] bg-transparent cursor-grab"
                    onclick={() => {
                      if (skipNextNavClick) return
                      if (node.kind === 'group') toggleNav(node.id)
                      else activateViewFromNav(node.viewId)
                    }}
                    onpointerdown={(ev) => onNavRowDown(ev, node.viewId, 'tree')}
                    onpointermove={onNavRowMove}
                    onpointerup={onNavRowUp}
                    onpointercancel={onNavRowCancel}
                    oncontextmenu={(ev) => navRowMenu(ev, node)}>
                    <box class="shrink-0" width={Math.max(0, node.depth ?? 1) * NAV_INDENT} height={1} />
                    {#if node.hasChildren}
                      <icon name={node.collapsed ? 'chevron-right' : 'chevron-down'} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
                    {/if}
                    <icon name={node.icon} class={`w-3 h-3 shrink-0 text-[${node.color}]`} />
                    <text class={`text-xs truncate ${navActive ? 'text-[var(--hl-fg)] font-medium' : 'text-[var(--hl-muted)]'}`}>{node.label}</text>
                  </button>
                  <button
                    objectName={`nav-pin-${node.viewId}`}
                    aria-label={`Pin ${node.label}`}
                    class={`flex items-center justify-center w-5 h-full rounded shrink-0 bg-transparent ${navActionsLook(node.viewId)}`}
                    onfocus={() => navReveal(node.viewId)}
                    onblur={() => navHideReveal(node.viewId)}
                    onclick={(ev) => {
                      ev.stopPropagation?.()
                      pinNavView(node.viewId)
                    }}>
                    <icon name="pin" class="w-3 h-3 text-[var(--hl-muted)]" />
                  </button>
                  <button
                    objectName={`nav-more-${node.viewId}`}
                    aria-label={`Actions for ${node.label}`}
                    class={`flex items-center justify-center w-5 h-full rounded shrink-0 bg-transparent ${navActionsLook(node.viewId)}`}
                    onfocus={() => navReveal(node.viewId)}
                    onblur={() => navHideReveal(node.viewId)}
                    onclick={(ev) => navRowMenu(ev, node)}>
                    <icon name="more-horizontal" class="w-3 h-3 text-[var(--hl-muted)]" />
                  </button>
                </box>
                </box>
              {/if}
            {/each}
          </scroll>
          {:else if activeLens === 'agent'}
          <box objectName="agent-history" class="relative flex flex-col flex-1 min-h-0">
            <box class="flex flex-row items-center justify-between h-9 px-3 shrink-0">
              <text objectName="agent-history-title" class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">History</text>
            </box>
            <scroll class="flex flex-col flex-1 min-h-0 gap-0.5 px-2 pb-2 scrollbar-none">
              {#each AGENT_CONVERSATIONS as title, i (title)}
                <button
                  objectName={`agent-history-item-${i + 1}`}
                  aria-label={`Conversation: ${title}`}
                  class={`flex flex-row items-center gap-2 w-full h-8 px-2 rounded-[6px] shrink-0 ${i === 0 ? (isGlass ? `bg-[${HL_GLASS.layer3muted}]` : 'bg-[var(--hl-layer3muted)]') : isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}>
                  <icon name={AGENT_LENS.icon} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
                  <text class={`text-[11px] truncate ${i === 0 ? 'text-[var(--hl-fg)] font-medium' : 'text-[var(--hl-muted)]'}`}>{title}</text>
                </button>
              {/each}
            </scroll>
          </box>
          {:else}
          <box
            objectName="lens-sidebar-placeholder"
            class="relative flex flex-col flex-1 items-center justify-center min-h-0 px-3">
            <text
              objectName="lens-sidebar-label"
              class="text-xs font-medium text-[var(--hl-fg)]">{activeLensDef.label}</text>
          </box>
          {/if}
        </box>
      </box>
      <box
        objectName="sidebar-resize-left"
        x={Math.max(0, leftPanelW - 4)}
        y={0}
        width={8}
        height={leftRect.h > 0 ? leftRect.h : rootSize.height}
        class="group absolute z-50 flex items-center justify-center cursor-col-resize"
        onpointerdown={(ev) => onSidebarResizeDown('left', ev)}
        onpointermove={onSidebarResizeMove}
        onpointerup={onSidebarResizeUp}
        onpointercancel={onSidebarResizeUp}>
        <box class={`w-0.5 h-8 rounded-full bg-[var(--hl-accent)] transition-opacity duration-100 ${sidebarResize?.side === 'left' ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
      </box>
      </box>
    {/if}

  <!-- Workspace area: the flat stage sits directly on the L0 bed (no L1 card wrapper). -->
  <box
    {@attach attachWorkspace}
    objectName="workspace-area"
    oncontextmenu={(ev) => contextWorkspaceMenu(ev)}
    class={`relative flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden bg-transparent ${activeLens === 'agent' ? 'hidden' : ''}`}>
    {#if isGlass && hasPanes && activeLens === 'workbench'}
      <!-- Frosted backdrop: blurred, saturated wallpaper aligned 1:1 with the sharp L0 bed. -->
      <image
        objectName="wallpaper-blur"
        src={wallpaperSrc}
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
    {/if}
    {#if lensOutgoing}
      <box
        objectName="lens-outgoing"
        aria-hidden="true"
        class={`absolute left-0 top-0 w-full h-full flex flex-col pointer-events-none ${lensOutgoingPx ? `translate-y-[${lensOutgoingPx}px]` : ''}`}>
        {#if lensOutgoing.workbench && lensOutgoing.config}
          <WorkspaceSnapshot
            config={lensOutgoing.config}
            {viewTitles}
            {material}
            {rim}
            {hideTabBar} />
        {:else}
          <box class="relative flex flex-col flex-1 items-center justify-center">
            <text class="text-sm font-medium text-[var(--hl-fg)]">{lensOutgoing.label}</text>
          </box>
        {/if}
      </box>
    {/if}
    <box
      objectName="lens-incoming"
      class={`relative flex flex-col flex-1 min-h-0 min-w-0 w-full ${lensIncomingPx ? `translate-y-[${lensIncomingPx}px]` : ''}`}>
    <!-- Workspace deck: the outgoing workspace slides out and the incoming one
         slides in from the opposite edge, x-translated with ease-out-circ. -->
    <box
      objectName="workspace-deck"
      class={`relative flex flex-col flex-1 min-h-0 min-w-0 w-full overflow-hidden ${activeLens === 'workbench' ? '' : 'hidden'}`}>
      {#if wsOutgoing}
        <box
          objectName="workspace-outgoing"
          aria-hidden="true"
          class={`absolute left-0 top-0 w-full h-full flex flex-col pointer-events-none ${outgoingX ? `translate-x-[${outgoingX}px]` : ''}`}>
          <WorkspaceSnapshot
            config={wsOutgoing.config}
            {viewTitles}
            {material}
            {rim}
            {hideTabBar} />
        </box>
      {/if}
      <box
        objectName="workspace-incoming"
        class={`absolute left-0 top-0 w-full h-full flex flex-col ${incomingX ? `translate-x-[${incomingX}px]` : ''}`}>
        <Stage
          bind:config
          motion={motionTier}
          {motionOptions}
          {clock}
          {material}
          {rim}
          {collapseInactiveTabs}
          {collapseAllTabs}
          tabBarHeight={hideTabBar ? 0 : HORIZON_METRICS.tabBarHeight}
          rightInset={pinDockInset}
          {viewTitles}
          {viewIcons}
          {viewFavicons}
          viewToolbars={VIEW_TOOLBARS}
          viewSidebars={VIEW_SIDEBARS}
          toolbarHeight={hideToolbar ? 0 : toolbarH}
          outerPadding={0}
          benchMode={args.includes('--bench')}
          onStageReady={(api) => { stageApi = api }}
          onFocusView={(vid) => { navSelectedId = vid }}
          onContextMenu={handleStageContextMenu}
          onSplitPane={handleSplitPane}
          onInsertPaneAtGutter={handleInsertPaneAtGutter}
          onAddTab={handleAddTab}
          onCloseTab={handleCloseTab}
          onClosePane={applyClosePane}
          onRequestClosePane={requestClosePane}
          onPinActiveTab={handlePinActiveTab}
          {groupLayouts}
          onNewGroupTab={handleNewGroupTab}
          onGroupConfigChange={handleGroupConfigChange}
          onGroupAllocateView={handleGroupAllocateView}
          onGroupClose={handleGroupClose}
          onGroupPinView={handleGroupPinView}
          onGroupSplitView={handleGroupSplitView}
          onCrossBoundaryDrop={handleCrossBoundaryDrop}
          onUngroupTabs={(paneId) => handleUngroupTabs(paneId)} />
      </box>
    </box>

    {#if activeLens !== 'workbench'}
      <box
        objectName="lens-main-placeholder"
        class="relative flex flex-col flex-1 min-h-0 min-w-0 w-full items-center justify-center">
        <text
          objectName="lens-main-label"
          class="text-sm font-medium text-[var(--hl-fg)]">{activeLensDef.label}</text>
      </box>
    {/if}
    </box>

    {#if activeLens === 'workbench'}
    <!-- Pin overlay: scrim (modal) + chassis hosting a full nested layout stage -->
    <box
      objectName="pin-scrim"
      style:opacity={pinOpen && !pinExiting ? pinScrim * 2 : 0} class={`absolute inset-0 z-20 bg-black/50 transition-opacity duration-150 ${pinOpen && !pinExiting && pinMode === 'modal' ? '' : 'pointer-events-none'} ${pinOpen && !pinExiting && pinScrim > 0.02 ? '' : 'opacity-0'}`}
      onpointerdown={() => { if (pinOpen && pinMode === 'modal') togglePinOpen() }} />
    {#if pinOpen}
      <box
        objectName="pin-chassis"
        x={pinRect.x}
        y={pinRect.y}
        width={pinRect.w}
        height={pinRect.h}
        class={`absolute z-30 flex flex-col rounded-[10px] overflow-hidden transition ${pinExiting ? 'duration-160 ease-in' : 'duration-200 ease-out'} ${pinEnterShown ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-2 scale-98'} ${pinMode === 'modal' ? 'shadow-xl' : ''} ${pinTransferActive ? 'pointer-events-none' : ''} ${isGlass ? 'bg-transparent' : ''}`}>
        {#if isGlass}
          <GlassPlate
            x={wsRect.x + pinRect.x}
            y={wsRect.y + pinRect.y}
            width={pinRect.w}
            height={pinRect.h}
            rootWidth={rootSize.width}
            rootHeight={rootSize.height}
            radius="rounded-[10px]"
            tint={`bg-[var(--hl-layer1)]/${Math.round(58 + pinTintMix * 12)}`}
            src={wallpaperSrc}
            name="pin-chassis-blur" />
        {/if}
        <Stage
          bind:config={pinConfig}
          motion={motionTier}
          {motionOptions}
          {clock}
          {material}
          {rim}
          {collapseInactiveTabs}
          {collapseAllTabs}
          tabBarHeight={hideTabBar ? 0 : HORIZON_METRICS.tabBarHeight}
          isPinOverlay={true}
          contextScope="pin"
          {pinMode}
          outerPadding={0}
          {viewTitles}
          {viewIcons}
          {viewFavicons}
          viewToolbars={VIEW_TOOLBARS}
          viewSidebars={VIEW_SIDEBARS}
          toolbarHeight={hideToolbar ? 0 : toolbarH}
          onStageReady={(api) => { pinStageApi = api }}
          onSplitPane={handlePinSplitPane}
          onInsertPaneAtGutter={handlePinInsertPaneAtGutter}
          onAddTab={handlePinAddTab}
          onUngroupTabs={(paneId) => handleUngroupTabs(paneId)}
          onCloseTab={handlePinCloseTab}
          onClosePane={applyPinClosePane}
          onRequestClosePane={requestClosePane}
          onTogglePinMode={togglePinMode}
          onUnpinActive={handleUnpinActiveTab}
          onPinDragMove={handlePinDragMove}
          onPinDragCancel={handlePinDragCancel}
          onPinDragEnd={handlePinDropToWorkspace}
          onContextMenu={handleStageContextMenu}
          {groupLayouts}
          onGroupConfigChange={handleGroupConfigChange}
          onGroupAllocateView={handleGroupAllocateView}
          onGroupClose={handleGroupClose}
          onGroupPinView={handleGroupPinView}
          onGroupSplitView={handleGroupSplitView}
          onNewGroupTab={handlePinNewGroupTab} />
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
            <box class={`w-0.5 h-8 rounded-full bg-[var(--hl-accent)] transition-opacity duration-100 ${pinResize ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
          </box>
        {/if}
      </box>
    {/if}
    {/if}

  </box>
      </box>
    </box>
  </box>

  {#if rightOpen || rightW > 0.5}
    <box objectName="sidebar-right-slot" class={`${activeLens === 'agent' && !compactShell ? `absolute right-[${ROOT_PAD}px] top-[${AGENT_RIGHT_SLOT_TOP}px] bottom-[${ROOT_PAD}px] z-30` : 'relative shrink-0 h-full'} ${compactShell ? 'overflow-visible z-50' : 'overflow-hidden'}`} width={compactShell ? 0 : rightW}>
    <box
      {@attach attachSidebar('right')}
      objectName="sidebar-right"
      tabindex={0}
      width={rightSidebarW}
      class={`absolute right-0 top-0 h-full flex flex-col rounded-[10px] overflow-hidden z-40 ${sidebarLook}`}
      oncontextmenu={(ev) => contextRegionMenu(ev, 'inspector')}>
      {#if isGlass}
        <image
          objectName="sidebar-right-blur"
          src={wallpaperSrc}
          x={-rightRect.x}
          y={-rightRect.y}
          width={rootSize.width}
          height={rootSize.height}
          class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
        <box class={`absolute pointer-events-none rounded-[10px] bg-[${HL_GLASS.layer1}]`} x={0} y={0} width={rightRect.w} height={rightRect.h} />
        <box class={`absolute pointer-events-none rounded-[10px] border border-[${HL_GLASS.borderLayer1}]`} x={0} y={0} width={rightRect.w} height={rightRect.h} />
      {/if}
      <box width={rightSidebarW} class="relative flex flex-col h-full overflow-hidden">
        <box class="flex flex-row items-center justify-between gap-2 px-3 h-9 shrink-0">
          <text objectName="sidebar-right-title" class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">{activeLens === 'agent' ? 'Turtle' : 'Inspector'}</text>
          <text class="text-[10px] text-[var(--hl-muted)]">{activeLens === 'agent' ? 'Agent' : `${pinTabCount} pinned`}</text>
        </box>
        {#if activeLens === 'agent'}
          <box objectName="agent-panel" class="relative flex flex-col flex-1 min-h-0 min-w-0 items-center justify-center gap-2 px-4 text-center">
            <icon name={AGENT_LENS.icon} class="w-5 h-5 text-[var(--hl-accent)]" />
            <text objectName="agent-panel-label" class="text-sm font-medium text-[var(--hl-fg)]">Turtle agent</text>
            <text class="text-xs text-[var(--hl-muted)]">Ask anything about your workspace.</text>
          </box>
        {:else}
        <scroll class="flex flex-col flex-1 min-h-0 gap-4 px-3 pb-3 scrollbar-none">
          <box class="flex flex-col gap-1">
            <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">Stage</text>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Panes</text>
              <text class="text-[11px] text-[var(--hl-fg)]">{summary.count}</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Tabs</text>
              <text class="text-[11px] text-[var(--hl-fg)]">{summary.tabs}</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Root split</text>
              <text class="text-[11px] text-[var(--hl-fg)]">{summary.rootRatio}</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Pinned</text>
              <text class="text-[11px] text-[var(--hl-fg)]">{pinTabCount}</text>
            </box>
          </box>

          <box class="flex flex-col gap-1">
            <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">Settings</text>
            <text class="text-[11px] px-1 text-[var(--hl-muted)]">Appearance, motion and stage actions live in Settings.</text>
          </box>

          <box class="flex flex-col gap-1">
            <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">Shortcuts</text>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Switch tabs</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌘,  ⌘.</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Reorder tab</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌥,  ⌥.</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Pin dialog</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌘/</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">New tab</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌘Space</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Pin / unpin tab</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌘P</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Activate pane</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌘←↑↓→</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Switch workspace</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌘⌥← →</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Close tab</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌥X</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Toggle sidebars</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌘[  ⌘]</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Split pane</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌥←↑↓→</text>
            </box>
            <box class="flex flex-row items-center justify-between h-6 px-1">
              <text class="text-[11px] text-[var(--hl-muted)]">Pane fullscreen</text>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">⌥⇧F</text>
            </box>
          </box>
        </scroll>
        {/if}
      </box>
    </box>
    <box
      objectName="sidebar-resize-right"
      x={compactShell ? -(rightPanelW + 4) : Math.max(0, SIDEBAR_GUTTER - 4)}
      y={0}
      width={8}
      height={rightRect.h > 0 ? rightRect.h : rootSize.height}
      class="group absolute z-50 flex items-center justify-center cursor-col-resize"
      onpointerdown={(ev) => onSidebarResizeDown('right', ev)}
      onpointermove={onSidebarResizeMove}
      onpointerup={onSidebarResizeUp}
      onpointercancel={onSidebarResizeUp}>
      <box class={`w-0.5 h-8 rounded-full bg-[var(--hl-accent)] transition-opacity duration-100 ${sidebarResize?.side === 'right' ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
    </box>
    </box>
  {/if}


  {#if navDrag && navDrag.active}
    <box
      objectName="nav-drag-chip"
      x={Math.max(4, Math.min(rootSize.width - 160, navDrag.x + 10))}
      y={Math.max(4, Math.min(rootSize.height - 32, navDrag.y + 10))}
      class={`absolute z-50 pointer-events-none flex flex-row items-center px-2 py-1 rounded border ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]/82` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'}`}>
      <text class="text-xs font-medium text-[var(--hl-fg)]">{viewTitles[navDrag.viewId] ?? navDrag.viewId}</text>
    </box>
  {/if}

  {#if contextMenu}
    <portal>
      <box
        objectName="context-menu-catcher"
        class="absolute inset-0"
        onpointerdown={() => closeContextMenu()}
        oncontextmenu={(ev) => {
          ev.preventDefault?.()
          closeContextMenu()
        }} />
      <box
        objectName="context-menu"
        x={contextMenu.x}
        y={contextMenu.y}
        width={contextMenu.width}
        height={contextMenu.height}
        class={`absolute z-20 flex flex-col p-1 rounded-lg overflow-hidden ${isGlass ? 'bg-transparent' : 'border border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'}`}>
        {#if isGlass}
          <GlassPlate
            x={contextMenu.x}
            y={contextMenu.y}
            width={contextMenu.width}
            height={contextMenu.height}
            rootWidth={rootSize.width}
            rootHeight={rootSize.height}
            radius="rounded-lg"
            tint="bg-[var(--hl-popover)]/82"
            src={wallpaperSrc}
            name="context-menu-blur" />
        {/if}
        {#if contextMenu.title}
          <text objectName="context-menu-title" class="px-2 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">{contextMenu.title}</text>
        {/if}
        {#each contextMenu.items as item, idx (item.id || `sep-${idx}`)}
          {#if item.separator}
            <box class={`h-px my-1 mx-0.5 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
          {:else}
            <button
              objectName={`context-item-${item.id}`}
              disabled={item.disabled}
              class={`group flex flex-row items-center justify-between gap-2 w-full h-7 px-2 rounded-[5px] shrink-0 ${item.disabled ? 'opacity-40' : isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
              onclick={() => runContextMenuItem(item)}>
              <box class="flex flex-row items-center gap-2 min-w-0">
                {#if item.icon}
                  <icon name={item.icon} class={`w-3 h-3 shrink-0 ${item.danger ? 'text-[var(--hl-tone-danger)]' : item.icon === 'check' ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
                {/if}
                <text class={`text-xs truncate ${item.danger ? 'text-[var(--hl-tone-danger)]' : 'text-[var(--hl-fg)]'}`}>{item.label}</text>
              </box>
              {#if item.hint}
                <text class="text-[10px] font-mono text-[var(--hl-muted)]">{item.hint}</text>
              {:else if item.icon === 'check'}
                <box class="w-3 h-3 shrink-0" />
              {/if}
            </button>
          {/if}
        {/each}
      </box>
    </portal>
  {/if}

  {#if pendingPaneClose}
    <ConfirmDialog
      open={true}
      count={pendingPaneClose.count}
      bounds={rootSize}
      {wallpaperSrc}
      confirmLabel={`Close ${pendingPaneClose.count} tabs`}
      onCancel={() => (pendingPaneClose = null)}
      onConfirm={handleConfirmClosePane} />
  {/if}

  {#if settingsOpen}
    <SettingsDialog
      bind:open={settingsOpen}
      bounds={rootSize}
      bind:size={settingsSize}
      bind:material
      bind:rim
      bind:motionTier
      bind:collapseInactiveTabs
      bind:collapseAllTabs
      wsName={wsLabel(activeDesk)}
      wsIcon={deskIcons[activeDesk]}
      wsIconChoices={WS_ICON_CHOICES}
      pinLabel={`Pinned${pinTabCount > 0 ? ` ${pinTabCount}` : ''}`}
      onRenameWorkspace={() => beginRenameDesk(activeDesk)}
      onSetWorkspaceName={setWorkspaceName}
      onChooseIcon={chooseDeskIcon}
      onExtraChange={handleExtraChange}
      wallpaperSrc={wallpaperSrc}
      onTogglePin={togglePinOpen}
      onSplitRoot={splitRoot}
      onMoveMain={moveMainPane}
      onCloseNeighbor={closeNeighbor}
      onLoadSeven={loadSeven}
      onReset={reset} />
  {/if}

</box>