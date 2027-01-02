import test from 'node:test'
import assert from 'node:assert/strict'
import { computeLayoutRects } from '@turtle.tech/compositor'
import {
  createStageCommandBus,
  STAGE_COMMAND_DESCRIPTORS
} from '../../../apps/compositor/src/commands/stage-commands.js'
import { installHorizonStageDevtools as installStub } from '../../../apps/compositor/src/devtools/stage-devtools-stub.js'
import { installHorizonStageDevtools as installWeb } from '../../../apps/compositor/src/devtools/stage-devtools-web.js'
import { handle, tools } from '../devtools/mcp.mjs'

const ICONS = ['layers', 'file', 'terminal', 'folder', 'code']
const METRICS = { gap: 6, outerPadding: 0, minPaneW: 120, minPaneH: 80 }

function makeMockHost() {
  const calls = []
  let activeDesk = 0
  let desks = [
    {
      root: {
        direction: 'horizontal',
        splitPoints: [0.5],
        views: [
          { id: 'p-main', tabs: ['v-main', 'v-notes'], activeTabIndex: 0 },
          { id: 'p-side', tabs: ['v-side'], activeTabIndex: 0 }
        ]
      }
    }
  ]
  let deskNames = ['Workspace 1']
  let deskIcons = ['layers']
  let lenses = [
    { id: 'workbench', label: 'Workbench', icon: 'layers' },
    { id: 'agent', label: 'Agent', icon: 'sparkles' }
  ]
  let activeLens = 'workbench'
  let sidebarLens = 'workbench'
  let pinOpen = false
  let commandPaletteOpen = false
  let settings = {
    workspaceName: 'Workspace 1',
    workspaceIcon: 'layers',
    material: 'glass',
    rim: 'hairline',
    motionTier: 'full',
    collapseInactiveTabs: true,
    collapseAllTabs: false,
    hideTabBar: false,
    hideToolbar: false,
    hideStats: false,
    themePresetId: 'turtle',
    wallpaperId: 'black',
    tabGeometryMs: 170,
    tabCurve: 'snappy',
    slideCurve: 'outExpo',
    hoverMs: 140,
    tabH: 24,
    toolbarH: 28,
    railPosition: 'left',
    mirrorSidebarsWithRail: true,
    leftSidebarWidth: 260,
    rightSidebarWidth: 260,
    shortcutOverrides: {},
    cssVars: {}
  }
  let formulaOverrides = {}
  let formulaRev = 0

  const tabApi = {
    activatePaneDirection: (dir) => calls.push(['activatePaneDirection', dir]),
    closeFocusedPane: () => calls.push(['closeFocusedPane']),
    togglePaneFullscreen: () => calls.push(['togglePaneFullscreen']),
    addFocusedTab: () => calls.push(['addFocusedTab']),
    closeFocusedTab: () => calls.push(['closeFocusedTab']),
    switchFocusedTab: (d) => calls.push(['switchFocusedTab', d]),
    moveFocusedTab: (d) => calls.push(['moveFocusedTab', d]),
    toggleViewFullscreen: () => calls.push(['toggleViewFullscreen'])
  }

  const host = {
    computeLayoutRects,
    metrics: METRICS,
    getIconChoices: () => ICONS,
    getDeskCount: () => desks.length,
    getActiveDesk: () => activeDesk,
    getLenses: () => lenses,
    getStageApi: () => tabApi,
    getPinStageApi: () => null,
    isPinOpen: () => pinOpen,
    isCommandPaletteOpen: () => commandPaletteOpen,
    getSnapshot: () => ({
      activeDesk,
      desks,
      deskNames,
      deskIcons,
      groupLayouts: {},
      pinConfig: { root: null },
      viewTitles: {},
      viewIcons: {},
      viewFavicons: {},
      railLenses: lenses,
      activeLens,
      sidebarLens,
      material: settings.material,
      rim: settings.rim,
      motionTier: settings.motionTier,
      collapseInactiveTabs: settings.collapseInactiveTabs,
      collapseAllTabs: settings.collapseAllTabs
    }),
    getSettings: () => ({ ...settings, workspaceName: deskNames[activeDesk], workspaceIcon: deskIcons[activeDesk] }),
    applySettings: (next, changedKeys) => {
      calls.push(['applySettings', changedKeys])
      settings = { ...settings, ...next }
      if (changedKeys.includes('workspaceName')) deskNames[activeDesk] = next.workspaceName
      if (changedKeys.includes('workspaceIcon')) deskIcons[activeDesk] = next.workspaceIcon
    },
    setShortcutOverrides: (overrides) => {
      calls.push(['setShortcutOverrides', overrides])
      settings = { ...settings, shortcutOverrides: { ...overrides } }
    },
    applySnapshot: (snap) => {
      calls.push(['applySnapshot', snap.desks.length])
      desks = snap.desks
      activeDesk = snap.activeDesk
      if (snap.deskNames) deskNames = snap.deskNames
      if (snap.deskIcons) deskIcons = snap.deskIcons
      if (snap.railLenses) lenses = snap.railLenses
      activeLens = snap.activeLens
      sidebarLens = snap.sidebarLens
      settings = {
        ...settings,
        material: snap.material,
        rim: snap.rim,
        motionTier: snap.motionTier,
        collapseInactiveTabs: snap.collapseInactiveTabs,
        collapseAllTabs: snap.collapseAllTabs
      }
    },
    createWorkspace: (name, icon) => {
      const idx = desks.length
      desks = [...desks, { root: { id: `p-${idx}`, tabs: [`v-${idx}`], activeTabIndex: 0 } }]
      deskNames = [...deskNames, name ?? `Workspace ${idx + 1}`]
      deskIcons = [...deskIcons, icon ?? 'layers']
      activeDesk = idx
      return { activeDesk: idx, name: deskNames[idx], icon: deskIcons[idx] }
    },
    switchDesk: (idx, cause) => {
      calls.push(['switchDesk', idx, cause])
      activeDesk = idx
    },
    renameWorkspace: (name, idx) => {
      const i = idx ?? activeDesk
      deskNames[i] = name
    },
    setWorkspaceIcon: (icon, idx) => {
      const i = idx ?? activeDesk
      deskIcons[i] = icon
    },
    resetWorkspace: () => calls.push(['resetWorkspace']),
    splitPane: (dir) => calls.push(['splitPane', dir]),
    groupPaneGroup: () => calls.push(['groupPaneGroup']),
    ungroupPaneGroup: () => calls.push(['ungroupPaneGroup']),
    leavePaneGroup: () => calls.push(['leavePaneGroup']),
    reopenClosedTab: () => calls.push(['reopenClosedTab']),
    unpinFocusedPinTab: () => calls.push(['unpinFocusedPinTab']),
    pinFocusedWorkspaceTab: () => calls.push(['pinFocusedWorkspaceTab']),
    togglePinOpen: () => { pinOpen = !pinOpen },
    toggleSidebar: (side) => calls.push(['toggleSidebar', side]),
    toggleBothSidebars: () => calls.push(['toggleBothSidebars']),
    stepLens: (delta) => calls.push(['stepLens', delta]),
    selectLens: (id) => { activeLens = id; sidebarLens = id },
    openSettings: (section) => calls.push(['openSettings', section]),
    setCommandPaletteOpen: (v) => { commandPaletteOpen = v },
    toggleShellUiZoom: () => calls.push(['toggleShellUiZoom']),
    readSheet: (path) => ({
      ok: true,
      path: path ?? null,
      sheet: { revision: formulaRev, overrides: { ...formulaOverrides } }
    }),
    validateFormula: (path, expression) => {
      if (path !== 'curves.snappy' && path !== 'tree.tabsMove.durationMs') {
        return { ok: false, errors: [{ path, expression, error: `unknown path ${path}` }] }
      }
      if (String(expression).includes('unknown')) {
        return { ok: false, errors: [{ path, expression, error: 'unknown function' }] }
      }
      return { ok: true, path, expression, dryRun: true }
    },
    setFormula: (path, expression) => {
      const check = host.validateFormula(path, expression)
      if (!check.ok) return check
      formulaOverrides[path] = expression
      formulaRev += 1
      return { ok: true, revision: formulaRev, path, next: expression }
    },
    resetFormulas: (path) => {
      if (path) delete formulaOverrides[path]
      else formulaOverrides = {}
      formulaRev += 1
      return { ok: true, revision: formulaRev, path: path ?? null }
    }
  }

  return { host, calls, getSettings: () => settings, getDesks: () => desks, getActiveDesk: () => activeDesk, getFormulaOverrides: () => formulaOverrides }
}

test('STAGE_COMMAND_DESCRIPTORS are JSON-serializable, unique, and ADR-0017 shaped', () => {
  const roundTripped = JSON.parse(JSON.stringify(STAGE_COMMAND_DESCRIPTORS))
  assert.equal(roundTripped.length, STAGE_COMMAND_DESCRIPTORS.length)
  const seen = new Set()
  for (const d of roundTripped) {
    assert.ok(typeof d.id === 'string' && d.id.length > 0)
    assert.ok(!seen.has(d.id), `duplicate command id ${d.id}`)
    seen.add(d.id)
    assert.ok(d.args && typeof d.args === 'object')
    assert.equal(typeof d.mutating, 'boolean')
    assert.equal(typeof d.dryRun, 'boolean')
    assert.ok(Array.isArray(d.capabilities) && d.capabilities.length > 0)
  }
})

test('createStageCommandBus validates args, supports dry-run, and records audit log', () => {
  const { host, calls } = makeMockHost()
  const bus = createStageCommandBus(host)

  const unknown = bus.runCommand('nope.cmd')
  assert.equal(unknown.ok, false)
  assert.equal(unknown.error.code, 'unknownCommand')
  assert.equal(unknown.meta.schema, 1)

  const missingArg = bus.runCommand('lens.select', {})
  assert.equal(missingArg.ok, false)
  assert.equal(missingArg.error.code, 'invalidArgs')

  const badEnum = bus.runCommand('sidebar.toggle', { side: 'middle' })
  assert.equal(badEnum.ok, false)
  assert.equal(badEnum.error.code, 'invalidArgs')

  const dry = bus.runCommand('workspace.create', { name: 'Dry Desk', icon: 'code' }, { dryRun: true })
  assert.equal(dry.ok, true)
  assert.equal(dry.data.dryRun, true)
  assert.equal(bus.getSnapshot().desks.length, 1)

  const created = bus.runCommand('workspace.create', { name: 'Agent Desk', icon: 'code' }, { actor: 'agent', origin: 'test' })
  assert.equal(created.ok, true)
  assert.equal(created.data.activeDesk, 1)
  assert.equal(bus.getSnapshot().deskNames[1], 'Agent Desk')
  assert.equal(bus.runCommand('workspace.switch', { index: 0 }).ok, true)
  assert.equal(bus.runCommand('workspace.switch', { index: 9 }).ok, false)
  assert.equal(bus.runCommand('workspace.rename', { name: 'Main' }).ok, true)
  assert.equal(bus.runCommand('workspace.setIcon', { icon: 'terminal' }).ok, true)
  assert.equal(bus.runCommand('workspace.setIcon', { icon: 'bogus' }).ok, false)
  assert.equal(bus.runCommand('workspace.reset').ok, true)

  for (const [cmd, args] of [
    ['pane.split', { direction: 'vertical' }],
    ['pane.focusDirection', { direction: 'right' }],
    ['pane.close', {}],
    ['pane.toggleFullscreen', {}],
    ['pane.toggleGroup', {}],
    ['pane.ungroupPane', {}],
    ['pane.leaveGroup', {}],
    ['tab.new', {}],
    ['tab.close', {}],
    ['tab.reopenClosed', {}],
    ['tab.switch', { delta: 1 }],
    ['tab.move', { delta: -1 }],
    ['tab.toggleFullscreen', {}],
    ['tab.togglePin', {}],
    ['pin.toggle', {}],
    ['sidebar.toggle', { side: 'left' }],
    ['sidebar.toggle', { side: 'both' }],
    ['lens.step', { delta: 1 }],
    ['lens.select', { id: 'agent' }],
    ['settings.open', { section: 'tabs' }],
    ['commandPalette.toggle', { open: true }],
    ['shell.toggleZoom', {}]
  ]) {
    const res = bus.runCommand(cmd, args)
    assert.equal(res.ok, true, `${cmd} failed: ${JSON.stringify(res)}`)
  }
  assert.equal(bus.runCommand('lens.select', { id: 'missing' }).ok, false)
  assert.ok(calls.length >= 15)
  const audit = bus.getAuditLog()
  assert.ok(audit.length > 0 && audit.every((e) => typeof e.requestId === 'string'))
})

test('data plane: settings.patch, shortcuts.set/reset, formula.read/set/reset', () => {
  const { host, getSettings, getFormulaOverrides } = makeMockHost()
  const bus = createStageCommandBus(host)

  // Settings: valid patch + strict unknown key + atomic rollback
  assert.equal(bus.runCommand('settings.get').ok, true)
  const dryPatch = bus.runCommand('settings.patch', { patch: { material: 'solid', tabH: 28 } }, { dryRun: true })
  assert.equal(dryPatch.ok, true)
  assert.equal(getSettings().material, 'glass')

  const okPatch = bus.runCommand('settings.patch', { patch: { material: 'solid', tabH: 28 } })
  assert.equal(okPatch.ok, true)
  assert.equal(getSettings().material, 'solid')
  assert.equal(getSettings().tabH, 28)

  const unknownStrict = bus.runCommand('settings.patch', { patch: { nopeKey: 1 }, strict: true })
  assert.equal(unknownStrict.ok, false)
  assert.match(unknownStrict.error.message, /nopeKey/)

  const badPatch = bus.runCommand('settings.patch', { patch: { rim: 'lit', tabH: 999 } })
  assert.equal(badPatch.ok, false)
  assert.equal(getSettings().rim, 'hairline', 'atomic rollback keeps rim unchanged')

  // Shortcuts: list, valid remap, conflict rejection, unknown id, reset
  const listed = bus.runCommand('shortcuts.list')
  assert.equal(listed.ok, true)
  assert.ok(listed.data.byId['commandPalette.toggle'])

  const remap = bus.runCommand('shortcuts.set', { overrides: { 'commandPalette.toggle': 'Mod+K' } })
  assert.equal(remap.ok, true)
  assert.equal(getSettings().shortcutOverrides['commandPalette.toggle'], 'Mod+K')

  const conflict = bus.runCommand('shortcuts.set', { overrides: { 'commandPalette.toggle': 'Mod+G' } })
  assert.equal(conflict.ok, false)
  assert.match(conflict.error.message, /conflicts/)
  assert.equal(getSettings().shortcutOverrides['commandPalette.toggle'], 'Mod+K')

  const unknownShortcut = bus.runCommand('shortcuts.set', { overrides: { 'no.such.shortcut': 'Mod+J' } })
  assert.equal(unknownShortcut.ok, false)

  assert.equal(bus.runCommand('shortcuts.reset', { id: 'commandPalette.toggle' }).ok, true)
  assert.equal(getSettings().shortcutOverrides['commandPalette.toggle'], undefined)

  // Formulas: read, dry-run invalid/valid, set, rollback, reset
  assert.equal(bus.runCommand('formula.read').ok, true)
  const fDry = bus.runCommand('formula.set', { path: 'curves.snappy', expression: '$t' }, { dryRun: true })
  assert.equal(fDry.ok, true)
  assert.equal(getFormulaOverrides()['curves.snappy'], undefined)

  const fBad = bus.runCommand('formula.set', { path: 'curves.snappy', expression: '$unknown($t)' })
  assert.equal(fBad.ok, false)
  assert.equal(getFormulaOverrides()['curves.snappy'], undefined)

  const fOk = bus.runCommand('formula.set', { path: 'curves.snappy', expression: '$t' })
  assert.equal(fOk.ok, true)
  assert.equal(getFormulaOverrides()['curves.snappy'], '$t')

  const fReset = bus.runCommand('formula.reset', { path: 'curves.snappy' })
  assert.equal(fReset.ok, true)
  assert.equal(getFormulaOverrides()['curves.snappy'], undefined)
})

test('golden JSON replay fixtures solve deterministically and reject corrupt snapshots', () => {
  const { host, getDesks } = makeMockHost()
  const bus = createStageCommandBus(host)

  const goldenCodingDesk = {
    version: 1,
    activeDesk: 1,
    desks: [
      {
        root: { id: 'p-home', tabs: ['v-home'], activeTabIndex: 0 }
      },
      {
        root: {
          direction: 'horizontal',
          splitPoints: [0.3, 0.75],
          views: [
            { id: 'p-tree', tabs: ['v-files'], activeTabIndex: 0 },
            {
              direction: 'vertical',
              splitPoints: [0.7],
              views: [
                { id: 'p-code', tabs: ['v-editor', 'v-diff'], activeTabIndex: 0 },
                { id: 'p-term', tabs: ['v-term'], activeTabIndex: 0 }
              ]
            },
            { id: 'p-agent', tabs: ['v-chat'], activeTabIndex: 0 }
          ]
        }
      }
    ],
    deskNames: ['Home', 'Coding'],
    deskIcons: ['layers', 'code'],
    material: 'solid',
    rim: 'hairline',
    motionTier: 'full',
    collapseInactiveTabs: true,
    collapseAllTabs: false
  }

  const solvedA = computeLayoutRects(goldenCodingDesk.desks[1].root, { width: 1024, height: 620 }, METRICS)
  const solvedB = computeLayoutRects(goldenCodingDesk.desks[1].root, { width: 1024, height: 620 }, METRICS)
  assert.equal(solvedA.paneList.length, 4)
  assert.deepEqual(
    solvedA.paneList.map((p) => ({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h })),
    solvedB.paneList.map((p) => ({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h }))
  )

  const dry = bus.runCommand('stage.applySnapshot', { snapshot: goldenCodingDesk }, { dryRun: true })
  assert.equal(dry.ok, true)
  assert.equal(dry.data.deskCount, 2)
  assert.equal(getDesks().length, 1)

  const applied = bus.runCommand('stage.applySnapshot', { snapshot: goldenCodingDesk })
  assert.equal(applied.ok, true)
  assert.equal(bus.getSnapshot().activeDesk, 1)
  assert.equal(bus.getSnapshot().desks.length, 2)

  // Corrupt fixtures must fail without altering live desks.
  const corruptFixtures = [
    { desks: [] },
    { desks: [{ root: { tabs: ['v-1'], activeTabIndex: 9 } }] },
    { desks: [{ root: { direction: 'diagonal', views: [], splitPoints: [] } }] },
    { desks: [{ root: { direction: 'horizontal', views: [{ id: 'p', tabs: ['a'], activeTabIndex: 0 }], splitPoints: ['bad'] } }] }
  ]
  for (const fixture of corruptFixtures) {
    const res = bus.runCommand('stage.applySnapshot', { snapshot: fixture })
    assert.equal(res.ok, false, `expected failure for ${JSON.stringify(fixture)}`)
  }
  assert.equal(getDesks().length, 2, 'live desks unchanged after corrupt snapshots')
})

test('web stage devtools bridge, stub, and MCP tools wire cleanly', async () => {
  const { host } = makeMockHost()
  const bus = createStageCommandBus(host)
  installStub()
  installWeb(bus)
  assert.equal(typeof globalThis.horizonStage.stageSnapshot, 'function')
  assert.ok(Array.isArray(globalThis.horizonStageCommands.stageCommands()))
  const missing = globalThis.horizonStageCommands.runStageCommand({})
  assert.equal(missing.ok, false)
  const ok = globalThis.horizonStageCommands.runStageCommand({ command: 'settings.get' })
  assert.equal(ok.ok, true)
  assert.ok(Array.isArray(globalThis.horizonStageCommands.stageAudit()))

  const listed = (await handle({ method: 'tools/list' })).tools
  for (const name of ['stageSnapshot', 'stageCommands', 'runStageCommand']) {
    const tool = listed.find((entry) => entry.name === name)
    assert.ok(tool, `${name} is listed in MCP tools`)
    assert.equal(tool.inputSchema.type, 'object')
  }
  assert.deepEqual(tools.find((entry) => entry.name === 'runStageCommand').inputSchema.required, ['command'])

  const failed = await handle(
    { method: 'tools/call', params: { name: 'runStageCommand', arguments: { command: 'settings.get' } } },
    async () => {
      throw new Error('Unknown command runStageCommand.')
    }
  )
  assert.equal(failed.isError, true)
  assert.match(failed.content[0].text, /Unknown command runStageCommand/)
})

test('monotonic revision, expectedRevision conflict check, undo/redo, and coalesceKey', () => {
  const { host, getSettings, getDesks, getFormulaOverrides } = makeMockHost()
  const bus = createStageCommandBus(host)
  const notifications = []
  const unsub = bus.subscribe((ev) => notifications.push(ev))

  assert.equal(bus.getRevision(), 0)
  assert.equal(bus.runCommand('stage.undo').error.code, 'emptyStack')
  assert.equal(bus.runCommand('stage.redo').error.code, 'emptyStack')

  // Read-only and dry-run do not advance revision
  assert.equal(bus.runCommand('settings.get').meta.revision, 0)
  assert.equal(bus.runCommand('settings.patch', { patch: { material: 'solid' } }, { dryRun: true }).meta.revision, 0)
  assert.equal(bus.getRevision(), 0)

  // Stale expectedRevision fails cleanly with conflict
  const conflict = bus.runCommand('settings.patch', { patch: { material: 'solid' } }, { expectedRevision: 5 })
  assert.equal(conflict.ok, false)
  assert.equal(conflict.error.code, 'conflict')
  assert.equal(getSettings().material, 'glass')
  assert.equal(bus.getRevision(), 0)

  // Non-integer expectedRevision fails with invalidArgs
  const badRev = bus.runCommand('settings.patch', { patch: { material: 'solid' } }, { expectedRevision: '0' })
  assert.equal(badRev.ok, false)
  assert.equal(badRev.error.code, 'invalidArgs')

  // 1. Settings patch with matching expectedRevision
  const r1 = bus.runCommand('settings.patch', { patch: { material: 'solid' } }, { expectedRevision: 0 })
  assert.equal(r1.ok, true)
  assert.equal(r1.meta.revision, 1)
  assert.equal(getSettings().material, 'solid')

  // 2. Shortcut remap
  const r2 = bus.runCommand('shortcuts.set', { overrides: { 'commandPalette.toggle': 'Mod+K' } })
  assert.equal(r2.ok, true)
  assert.equal(r2.meta.revision, 2)

  // 3. Formula set
  const r3 = bus.runCommand('formula.set', { path: 'curves.snappy', expression: '$t' })
  assert.equal(r3.ok, true)
  assert.equal(r3.meta.revision, 3)

  // 4. Workspace create
  const r4 = bus.runCommand('workspace.create', { name: 'Agent Desk', icon: 'code' })
  assert.equal(r4.ok, true)
  assert.equal(r4.meta.revision, 4)
  assert.equal(getDesks().length, 2)

  // History lists newest first
  const hist = bus.runCommand('stage.history', { limit: 10 })
  assert.equal(hist.ok, true)
  assert.equal(hist.data.undoCount, 4)
  assert.equal(hist.data.undo[0].command, 'workspace.create')

  // Dry-run undo previews without mutating
  const uDry = bus.runCommand('stage.undo', {}, { dryRun: true })
  assert.equal(uDry.ok, true)
  assert.equal(uDry.data.command, 'workspace.create')
  assert.equal(getDesks().length, 2)

  // Undo all 4 in reverse order
  assert.equal(bus.runCommand('stage.undo').ok, true)
  assert.equal(getDesks().length, 1)

  assert.equal(bus.runCommand('stage.undo').ok, true)
  assert.equal(getFormulaOverrides()['curves.snappy'], undefined)

  assert.equal(bus.runCommand('stage.undo').ok, true)
  assert.equal(getSettings().shortcutOverrides['commandPalette.toggle'], undefined)

  assert.equal(bus.runCommand('stage.undo').ok, true)
  assert.equal(getSettings().material, 'glass')
  assert.equal(bus.getHistory().redoCount, 4)

  // Redo settings patch
  assert.equal(bus.runCommand('stage.redo').ok, true)
  assert.equal(getSettings().material, 'solid')

  // Coalesce consecutive edits with same coalesceKey
  const c1 = bus.runCommand('settings.patch', { patch: { tabH: 26 } }, { coalesceKey: 'tabH-drag' })
  const c2 = bus.runCommand('settings.patch', { patch: { tabH: 30 } }, { coalesceKey: 'tabH-drag' })
  assert.equal(c1.ok, true)
  assert.equal(c2.ok, true)
  assert.equal(getSettings().tabH, 30)
  assert.equal(bus.getHistory().undoCount, 2, 'coalesced into a single undo entry')
  assert.equal(bus.getHistory().redoCount, 0, 'new mutation clears redo stack')

  assert.equal(bus.runCommand('stage.undo').ok, true)
  assert.equal(getSettings().tabH, 24, 'single undo reverts whole coalesced burst')

  assert.ok(notifications.length >= 6)
  unsub()
})
