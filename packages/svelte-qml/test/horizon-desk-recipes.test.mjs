import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { computeLayoutRects } from '@turtle.tech/compositor'
import { httpRequest as webHttpRequest } from '../src/platform-web.js'
import { DESK_RECIPE_PRESETS, compileDeskRecipe } from '../../../apps/compositor/src/layout/desk-recipes.js'
import { createStageCommandBus } from '../../../apps/compositor/src/commands/stage-commands.js'
import { createProblemsStore } from '../../../apps/compositor/src/model/problems-store.js'
import { createLocalStageStore } from '../../../apps/compositor/src/model/stage-store.js'
import { createTrellisSyncController } from '../../../apps/compositor/src/controllers/trellis-sync-controller.js'
import { resetFormulas, setFormula } from '../../../apps/compositor/src/motion/formula-sheet.js'

const ICONS = ['layers', 'file', 'terminal', 'folder', 'code']
const METRICS = { gap: 6, outerPadding: 0, minPaneW: 120, minPaneH: 80 }

function memStorage() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)) },
    removeItem: (k) => { m.delete(k) }
  }
}

function startMockHub() {
  const entities = new Map()
  const writes = []

  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url, 'http://127.0.0.1')
    if (urlObj.pathname === '/events' && req.method === 'GET') {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'SSE disabled in mock' }))
      return
    }
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const bodyText = Buffer.concat(chunks).toString('utf8')
      const sendJson = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(payload))
      }
      if (urlObj.pathname === '/entities' && req.method === 'POST') {
        const body = JSON.parse(bodyText || '{}')
        const id = body.id
        if (!id) return sendJson(400, { error: 'Missing id' })
        entities.set(id, { id, type: body.type || 'Entity', attrs: body.attributes || {} })
        writes.push({ method: 'POST', id, attrs: body.attributes || {} })
        return sendJson(201, { ok: true, id })
      }
      if (urlObj.pathname.startsWith('/entities/')) {
        const id = decodeURIComponent(urlObj.pathname.slice('/entities/'.length))
        if (req.method === 'GET') {
          const ent = entities.get(id)
          if (!ent) return sendJson(404, { error: 'Not found' })
          return sendJson(200, { id: ent.id, type: ent.type, ...ent.attrs })
        }
        if (req.method === 'PUT') {
          const existing = entities.get(id)
          if (!existing) return sendJson(404, { error: 'Not found' })
          const attrs = JSON.parse(bodyText || '{}')
          existing.attrs = attrs
          entities.set(id, existing)
          writes.push({ method: 'PUT', id, attrs })
          return sendJson(200, { ok: true, id })
        }
      }
      sendJson(404, { error: 'Not found' })
    })
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        entities,
        writes,
        close: () => new Promise((r) => server.close(r))
      })
    })
  })
}

test('compileDeskRecipe compiles all 5 presets and solves with @turtle.tech/compositor', () => {
  const expectedPanes = {
    single: 1,
    split: 2,
    coding: 3,
    'tri-column': 3,
    'grid-2x2': 4
  }

  for (const preset of DESK_RECIPE_PRESETS) {
    const res = compileDeskRecipe(
      { preset, name: `Desk ${preset}`, icon: 'code' },
      { iconChoices: ICONS, computeLayoutRects, metrics: METRICS }
    )
    assert.equal(res.ok, true, `preset ${preset} failed: ${res.error}`)
    assert.equal(res.paneCount, expectedPanes[preset])
    assert.equal(res.name, `Desk ${preset}`)
    assert.equal(res.icon, 'code')
    const solved = computeLayoutRects(res.config.root, { width: 1200, height: 800 }, METRICS)
    assert.equal(solved.paneList.length, expectedPanes[preset])
    assert.ok(Object.keys(res.viewTitles).length >= expectedPanes[preset])
  }
})

test('compileDeskRecipe supports 4-pane coding preset, multi-tab panes, and custom ratios', () => {
  const res = compileDeskRecipe(
    {
      preset: 'coding',
      ratios: [0.2, 0.75],
      panes: [
        'Explorer',
        { title: 'Code', tabs: [{ title: 'App.svelte', icon: 'code' }, 'README.md'] },
        { title: 'Shell', icon: 'terminal' },
        { title: 'Agent', icon: 'layers' }
      ]
    },
    { iconChoices: ICONS, computeLayoutRects, metrics: METRICS }
  )
  assert.equal(res.ok, true)
  assert.equal(res.paneCount, 4)
  assert.equal(res.tabCount, 5)
  assert.deepEqual(res.config.root.splitPoints, [0.2, 0.75])
  assert.equal(res.config.root.views.length, 3)
  const solved = computeLayoutRects(res.config.root, { width: 1280, height: 800 }, METRICS)
  assert.equal(solved.paneList.length, 4)
})

test('compileDeskRecipe rejects invalid presets, ratios, icons, and malformed input', () => {
  assert.equal(compileDeskRecipe(null).ok, false)
  assert.equal(compileDeskRecipe({ preset: 'unknown' }).ok, false)
  assert.equal(compileDeskRecipe({ preset: 'split', ratios: [0.3, 0.7] }).ok, false)
  assert.equal(compileDeskRecipe({ preset: 'tri-column', ratios: [0.7, 0.3] }).ok, false)
  assert.equal(compileDeskRecipe({ preset: 'split', ratios: [0.05] }).ok, false)
  assert.equal(compileDeskRecipe({ preset: 'single', icon: 'nope' }, { iconChoices: ICONS }).ok, false)
  assert.equal(compileDeskRecipe({ preset: 'single', panes: 'not-an-array' }).ok, false)
})

test('desk.applyRecipe executes via StageCommands, supports dryRun, reports Problems, and is undoable/redoable', () => {
  let seq = 200
  const state = {
    desks: [
      {
        id: 'desk-1',
        name: 'Workspace 1',
        icon: 'layers',
        config: { root: { id: 'p-1', tabs: ['v-1'], activeTabIndex: 0 } },
        focusedPaneId: 'p-1'
      }
    ],
    activeDeskIndex: 0,
    viewTitles: { 'v-1': 'Welcome' },
    viewIcons: { 'v-1': 'file' }
  }

  const problems = createProblemsStore()
  const bus = createStageCommandBus({
    problems,
    computeLayoutRects,
    metrics: METRICS,
    getIconChoices: () => ICONS,
    allocId: (prefix) => `${prefix}-${++seq}`,
    getSnapshot: () => ({
      version: 1,
      activeDeskIndex: state.activeDeskIndex,
      desks: state.desks.map((d) => ({
        id: d.id,
        name: d.name,
        icon: d.icon,
        root: d.config.root,
        focusedPaneId: d.focusedPaneId
      })),
      viewTitles: { ...state.viewTitles },
      viewIcons: { ...state.viewIcons }
    }),
    applySnapshot: (snap) => {
      state.activeDeskIndex = snap.activeDeskIndex
      state.desks = snap.desks.map((d) => ({
        id: d.id,
        name: d.name,
        icon: d.icon,
        config: { root: d.root },
        focusedPaneId: d.focusedPaneId
      }))
      state.viewTitles = { ...snap.viewTitles }
      state.viewIcons = { ...snap.viewIcons }
      return { ok: true }
    },
    applyDeskRecipe: (compiled, opts) => {
      const firstPaneId =
        compiled.config.root.id ||
        compiled.config.root.views[0].id ||
        compiled.config.root.views[0].views[0].id
      if (opts.createWorkspace) {
        const nextDesk = {
          id: `desk-${state.desks.length + 1}`,
          name: compiled.name || `Desk ${state.desks.length + 1}`,
          icon: compiled.icon || 'layers',
          config: compiled.config,
          focusedPaneId: firstPaneId
        }
        state.desks = [...state.desks, nextDesk]
        state.activeDeskIndex = state.desks.length - 1
      } else {
        const d = state.desks[state.activeDeskIndex]
        d.config = compiled.config
        if (compiled.name) d.name = compiled.name
        if (compiled.icon) d.icon = compiled.icon
        d.focusedPaneId = firstPaneId
      }
      state.viewTitles = { ...state.viewTitles, ...compiled.viewTitles }
      state.viewIcons = { ...state.viewIcons, ...compiled.viewIcons }
      return { ok: true, workspaceIndex: state.activeDeskIndex }
    }
  })

  // Invalid preset is caught by schema arg validation; invalid ratios fail recipe compile and report a Problem.
  const badPreset = bus.runCommand('desk.applyRecipe', { preset: 'nope' })
  assert.equal(badPreset.ok, false)
  assert.equal(badPreset.error.code, 'invalidArgs')

  const bad = bus.runCommand('desk.applyRecipe', { preset: 'split', ratios: [0.05] })
  assert.equal(bad.ok, false)
  assert.equal(bad.error.code, 'validationFailed')
  assert.ok(problems.list().some((p) => p.source === 'stage' && p.entityId === 'desk.applyRecipe'))
  assert.equal(state.desks[0].name, 'Workspace 1')

  // dryRun validates without mutating state.
  const dry = bus.runCommand(
    'desk.applyRecipe',
    { preset: 'coding', name: 'Code Desk', icon: 'code' },
    { dryRun: true }
  )
  assert.equal(dry.ok, true)
  assert.equal(dry.data.dryRun, true)
  assert.equal(dry.data.paneCount, 3)
  assert.equal(state.desks[0].name, 'Workspace 1')

  // Apply recipe in-place clears layout problems and updates desk.
  const applied = bus.runCommand('desk.applyRecipe', {
    preset: 'coding',
    name: 'Code Desk',
    icon: 'code'
  })
  assert.equal(applied.ok, true)
  assert.equal(applied.data.paneCount, 3)
  assert.equal(state.desks[0].name, 'Code Desk')
  assert.equal(state.desks[0].icon, 'code')
  assert.equal(problems.list().filter((p) => p.entityId === 'desk.applyRecipe').length, 0)

  // Undo restores original single-pane desk.
  const undone = bus.runCommand('stage.undo')
  assert.equal(undone.ok, true)
  assert.equal(undone.data.command, 'desk.applyRecipe')
  assert.equal(state.desks[0].name, 'Workspace 1')
  assert.equal(state.desks[0].config.root.id, 'p-1')

  // Redo re-applies the coding desk.
  const redone = bus.runCommand('stage.redo')
  assert.equal(redone.ok, true)
  assert.equal(state.desks[0].name, 'Code Desk')

  // createWorkspace: true adds a second desk.
  const created = bus.runCommand('desk.applyRecipe', {
    preset: 'grid-2x2',
    name: 'Monitor',
    createWorkspace: true
  })
  assert.equal(created.ok, true)
  assert.equal(state.desks.length, 2)
  assert.equal(state.activeDeskIndex, 1)
  assert.equal(state.desks[1].name, 'Monitor')
})

test('createTrellisSyncController debounces local settings/formula pushes without echoing remote pulls', async () => {
  const hub = await startMockHub()
  resetFormulas()
  try {
    let settings = { material: 'glass', tabH: 26, shortcutOverrides: {} }
    let remoteSettingsCalls = 0
    let remoteFormulasCalls = 0

    const storage = memStorage()
    const ctrl = createTrellisSyncController({
      localStore: createLocalStageStore({ storage }),
      request: webHttpRequest,
      storage,
      skipAutoConnect: true,
      pushDebounceMs: 25,
      getSettings: () => settings,
      getIconChoices: () => ICONS,
      computeLayoutRects,
      metrics: METRICS,
      onRemoteSettings: (next) => {
        remoteSettingsCalls += 1
        settings = next
        // Simulate App.svelte's applySettingsFromHost calling schedulePushSettings
        ctrl.schedulePushSettings(settings)
      },
      onRemoteFormulas: () => {
        remoteFormulasCalls += 1
      }
    })

    try {
      // Seed remote Hub with settings & formulas before connecting.
      hub.entities.set('horizon:settings:default', {
        id: 'horizon:settings:default',
        type: 'HorizonSettings',
        attrs: { material: 'solid', tabH: 30 }
      })
      hub.entities.set('horizon:formula-sheet:default', {
        id: 'horizon:formula-sheet:default',
        type: 'HorizonFormulaSheet',
        attrs: { overrides: { 'curves.snappy': '$t' }, revision: 2 }
      })

      const conn = ctrl.connect({ url: hub.url, stream: false, pollMs: 0 }, { persist: false })
      assert.equal(conn.ok, true)

      // Pull applies remote settings & formulas; applyingRemote guard must suppress echo pushes.
      const pullRes = await ctrl.pull()
      assert.equal(pullRes.ok, true)
      assert.equal(remoteSettingsCalls, 1)
      assert.equal(remoteFormulasCalls, 1)
      assert.equal(settings.material, 'solid')

      await new Promise((r) => setTimeout(r, 80))
      assert.equal(hub.writes.length, 0, 'remote pull must not echo writes back to Hub')

      // Local settings burst coalesces into a single debounced PUT.
      settings = { ...settings, tabH: 28 }
      assert.equal(ctrl.schedulePushSettings(settings), true)
      settings = { ...settings, tabH: 32 }
      assert.equal(ctrl.schedulePushSettings(settings), true)

      // Local formula edit triggers a debounced PUT.
      const fRes = setFormula('curves.snappy', '$bezier($t, 0.25, 0.8, 0.2, 1)')
      assert.equal(fRes.ok, true)

      await new Promise((r) => setTimeout(r, 120))

      const settingsWrites = hub.writes.filter((w) => w.id === 'horizon:settings:default')
      const formulaWrites = hub.writes.filter((w) => w.id === 'horizon:formula-sheet:default')
      assert.equal(settingsWrites.length, 1, 'rapid settings edits should coalesce to 1 push')
      assert.equal(settingsWrites[0].attrs.settings.tabH, 32)
      assert.equal(formulaWrites.length, 1, 'local formula edit should push once')
      assert.equal(formulaWrites[0].attrs.overrides['curves.snappy'], '$bezier($t, 0.25, 0.8, 0.2, 1)')
    } finally {
      ctrl.dispose()
    }
  } finally {
    resetFormulas()
    await hub.close()
  }
})
