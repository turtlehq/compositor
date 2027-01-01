import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { computeLayoutRects } from '@turtle.tech/compositor'
import { httpRequest as qmlHttpRequest } from '../src/platform.js'
import { httpRequest as webHttpRequest } from '../src/platform-web.js'
import { createProblemsStore } from '../../../apps/compositor/src/model/problems-store.js'
import { createLocalStageStore, validateStageSnapshot } from '../../../apps/compositor/src/model/stage-store.js'
import {
  createTrellisHubClient,
  createTrellisStageStore,
  horizonEntityIds,
  parseTrellisUrl,
  resolveTrellisConfig,
  saveTrellisConfig,
  clearTrellisConfig
} from '../../../apps/compositor/src/model/trellis-store.js'
import { applySettingsObject } from '../../../apps/compositor/src/settings/settings-json.js'
import { createStageCommandBus } from '../../../apps/compositor/src/commands/stage-commands.js'
import { handle, tools } from '../devtools/mcp.mjs'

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
  const seenHeaders = []
  let formatMode = 'flat' // 'flat' | 'data' | 'attributes' | 'facts'

  const formatEntity = (ent) => {
    if (formatMode === 'data') return { data: { id: ent.id, type: ent.type, ...ent.attrs } }
    if (formatMode === 'attributes') return { id: ent.id, type: ent.type, attributes: ent.attrs }
    if (formatMode === 'facts') {
      const facts = Object.keys(ent.attrs).map((k) => ({ a: k, v: ent.attrs[k] }))
      return { id: ent.id, type: ent.type, facts }
    }
    return { id: ent.id, type: ent.type, ...ent.attrs }
  }

  const server = http.createServer((req, res) => {
    seenHeaders.push({ method: req.method, url: req.url, headers: { ...req.headers } })
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const bodyText = Buffer.concat(chunks).toString('utf8')
      const urlObj = new URL(req.url, 'http://127.0.0.1')
      const sendJson = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(payload))
      }

      if (urlObj.pathname === '/entities' && req.method === 'GET') {
        const type = urlObj.searchParams.get('type')
        const items = []
        for (const ent of entities.values()) {
          if (type && ent.type !== type) continue
          items.push(formatEntity(ent))
        }
        sendJson(200, { data: items })
        return
      }
      if (urlObj.pathname === '/entities' && req.method === 'POST') {
        const body = JSON.parse(bodyText || '{}')
        const id = body.id
        if (!id) return sendJson(400, { error: 'Missing id' })
        entities.set(id, { id, type: body.type || 'Entity', attrs: body.attributes || {} })
        sendJson(201, { ok: true, id })
        return
      }
      if (urlObj.pathname.startsWith('/entities/')) {
        const id = decodeURIComponent(urlObj.pathname.slice('/entities/'.length))
        if (req.method === 'GET') {
          const ent = entities.get(id)
          if (!ent) return sendJson(404, { error: 'Not found' })
          sendJson(200, formatEntity(ent))
          return
        }
        if (req.method === 'PUT') {
          const existing = entities.get(id)
          if (!existing) return sendJson(404, { error: 'Not found' })
          existing.attrs = JSON.parse(bodyText || '{}')
          entities.set(id, existing)
          sendJson(200, { ok: true, id })
          return
        }
        if (req.method === 'DELETE') {
          entities.delete(id)
          sendJson(200, { ok: true, id })
          return
        }
      }
      sendJson(404, { error: 'Route not found' })
    })
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        entities,
        seenHeaders,
        setFormatMode: (m) => { formatMode = m },
        close: () => new Promise((r) => server.close(r))
      })
    })
  })
}

test('httpRequest works identically in platform.js and platform-web.js', async () => {
  const hub = await startMockHub()
  try {
    hub.entities.set('test:1', { id: 'test:1', type: 'Note', attrs: { title: 'hello' } })
    for (const reqFn of [qmlHttpRequest, webHttpRequest]) {
      const ok = await reqFn({ url: `${hub.url}/entities/test%3A1`, method: 'GET' })
      assert.equal(ok.ok, true)
      assert.equal(ok.status, 200)
      assert.equal(ok.json.title, 'hello')

      const missing = await reqFn({ url: `${hub.url}/entities/missing`, method: 'GET' })
      assert.equal(missing.ok, false)
      assert.equal(missing.status, 404)
    }

    const fail = await webHttpRequest({ url: 'http://127.0.0.1:1/nope', timeoutMs: 250 })
    assert.equal(fail.ok, false)
    assert.equal(fail.status, 0)
    assert.ok(typeof fail.error === 'string' && fail.error.length > 0)
  } finally {
    await hub.close()
  }
})

test('resolveTrellisConfig checks launch args, query string, globalConfig, then storage', () => {
  const storage = memStorage()
  assert.equal(resolveTrellisConfig({ storage }), null)

  saveTrellisConfig({ url: 'http://127.0.0.1:9999/', profile: 'work', apiKey: 'k1', lane: 'agent:a' }, storage)
  assert.equal(parseTrellisUrl('not-a-url'), null)
  assert.equal(parseTrellisUrl('http://127.0.0.1:9999///'), 'http://127.0.0.1:9999')

  const fromStorage = resolveTrellisConfig({ storage })
  assert.deepEqual(fromStorage, { url: 'http://127.0.0.1:9999', profile: 'work', apiKey: 'k1', lane: 'agent:a' })

  const fromGlobal = resolveTrellisConfig({ storage, globalConfig: { url: 'http://127.0.0.1:8888', profile: 'g' } })
  assert.equal(fromGlobal.url, 'http://127.0.0.1:8888')

  const fromSearch = resolveTrellisConfig({
    storage,
    globalConfig: { url: 'http://127.0.0.1:8888' },
    search: '?trellisHub=http%3A%2F%2F127.0.0.1%3A7777&trellisLane=agent%3Aweb&trellisProfile=dev'
  })
  assert.equal(fromSearch.url, 'http://127.0.0.1:7777')
  assert.equal(fromSearch.lane, 'agent:web')
  assert.equal(fromSearch.profile, 'dev')

  const fromArgs = resolveTrellisConfig({
    storage,
    search: '?trellisHub=http://127.0.0.1:7777',
    launchArgs: ['--trellis-hub', 'http://127.0.0.1:6666', '--trellis-key=qtkey', '--trellis-profile', 'qt']
  })
  assert.equal(fromArgs.url, 'http://127.0.0.1:6666')
  assert.equal(fromArgs.apiKey, 'qtkey')
  assert.equal(fromArgs.profile, 'qt')

  clearTrellisConfig(storage)
  assert.equal(resolveTrellisConfig({ storage }), null)
})

test('createTrellisHubClient handles CRUD, auth/lane headers, and all payload shapes', async () => {
  const hub = await startMockHub()
  try {
    const client = createTrellisHubClient({
      url: hub.url,
      apiKey: 'secret-token',
      lane: 'agent:compositor',
      request: webHttpRequest
    })

    const miss = await client.getEntity('horizon:settings:default')
    assert.equal(miss.ok, true)
    assert.equal(miss.found, false)

    const up1 = await client.upsertEntity({
      id: 'horizon:settings:default',
      type: 'HorizonSettings',
      attrs: { material: 'solid', tabH: 28 }
    })
    assert.equal(up1.ok, true)

    const up2 = await client.upsertEntity({
      id: 'horizon:settings:default',
      type: 'HorizonSettings',
      attrs: { material: 'glass', tabH: 30 }
    })
    assert.equal(up2.ok, true)

    const getReq = hub.seenHeaders.find((r) => r.method === 'PUT')
    assert.equal(getReq.headers.authorization, 'Bearer secret-token')
    assert.equal(getReq.headers['x-trellis-lane'], 'agent:compositor')

    for (const mode of ['flat', 'data', 'attributes', 'facts']) {
      hub.setFormatMode(mode)
      const got = await client.getEntity('horizon:settings:default')
      assert.equal(got.ok, true, mode)
      assert.equal(got.found, true, mode)
      assert.equal(got.entity.attrs.material, 'glass', mode)
      assert.equal(got.entity.attrs.tabH, 30, mode)
    }

    const listed = await client.listEntities({ type: 'HorizonSettings' })
    assert.equal(listed.ok, true)
    assert.equal(listed.items.length, 1)

    const del = await client.deleteEntity('horizon:settings:default')
    assert.equal(del.ok, true)
    const afterDel = await client.getEntity('horizon:settings:default')
    assert.equal(afterDel.found, false)
  } finally {
    await hub.close()
  }
})

test('createTrellisStageStore validates on pull, records Problems, and auto-clears when fixed', async () => {
  const hub = await startMockHub()
  try {
    const storage = memStorage()
    const problems = createProblemsStore()
    const localStore = createLocalStageStore({ storage })
    let settings = {
      workspaceName: 'Workspace 1',
      workspaceIcon: 'layers',
      material: 'glass',
      rim: 'hairline',
      motionTier: 'full',
      collapseInactiveTabs: true,
      collapseAllTabs: false,
      tabH: 24,
      shortcutOverrides: {}
    }
    let stage = {
      version: 1,
      activeDesk: 0,
      desks: [{ root: { id: 'p-1', tabs: ['v-1'], activeTabIndex: 0 } }],
      deskNames: ['Main'],
      deskIcons: ['layers'],
      material: 'glass',
      rim: 'hairline',
      motionTier: 'full',
      collapseInactiveTabs: true,
      collapseAllTabs: false
    }
    let formulas = {}

    const store = createTrellisStageStore({
      localStore,
      storage,
      request: webHttpRequest,
      problems,
      validateSettings: (raw) => applySettingsObject(raw, settings, { iconChoices: ICONS, strict: true }),
      validateFormula: (path, expr) => {
        if (String(expr).includes('unknown')) {
          return { ok: false, errors: [{ path, expression: expr, error: 'unknown function in expression' }] }
        }
        return { ok: true, path, expression: expr }
      },
      validateSnapshot: (cand) => validateStageSnapshot(cand, { computeLayoutRects, metrics: METRICS }),
      getLocalStage: () => stage,
      getLocalSettings: () => settings,
      getLocalFormulas: () => ({ ok: true, sheet: { revision: 1, overrides: formulas } }),
      onRemoteSettings: (next) => { settings = { ...settings, ...next } },
      onRemoteFormulas: (ov) => { formulas = { ...ov } },
      onRemoteStage: (snap) => { stage = snap }
    })

    const ids = horizonEntityIds('default')
    assert.equal(store.connect({ url: hub.url, profile: 'default', lane: 'agent:dogfood' }).ok, true)

    // 1. Push initial state to Hub
    const pushed = await store.syncNow('push')
    assert.equal(pushed.ok, true)
    assert.equal(pushed.pushed.stage, true)
    assert.equal(pushed.pushed.settings, true)
    assert.equal(pushed.pushed.formulas, true)
    assert.ok(hub.entities.has(ids.stage))
    assert.ok(hub.entities.has(ids.desk(0)))
    assert.ok(hub.entities.has(ids.settings))
    assert.ok(hub.entities.has(ids.formulaSheet))

    // 2. Corrupt all 3 remote rows + conflicting shortcut on Hub -> live state MUST stay intact
    hub.entities.set(ids.settings, {
      id: ids.settings,
      type: 'HorizonSettings',
      attrs: { settings: { tabH: 999, shortcutOverrides: { 'commandPalette.toggle': 'Mod+G' } } }
    })
    hub.entities.set(ids.formulaSheet, {
      id: ids.formulaSheet,
      type: 'HorizonFormulaSheet',
      attrs: { overrides: { 'curves.snappy': '$t', 'curves.outExpo': '$unknown($t)' } }
    })
    hub.entities.set(ids.desk(0), {
      id: ids.desk(0),
      type: 'HorizonDesk',
      attrs: { index: 0, name: 'Broken', icon: 'layers', layout: { root: { id: 'p-1', tabs: ['v-1'], activeTabIndex: 99 } } }
    })

    const badPull = await store.pull()
    assert.equal(badPull.ok, true)
    assert.equal(badPull.pulled.settings, false)
    assert.equal(badPull.pulled.formulas, false)
    assert.equal(badPull.pulled.stage, false)

    // Live state untouched
    assert.equal(settings.tabH, 24)
    assert.deepEqual(settings.shortcutOverrides, {})
    assert.deepEqual(formulas, {})
    assert.equal(stage.deskNames[0], 'Main')

    // All 4 problems surfaced with entityId + path + actionable fix prompt
    const list = problems.list()
    assert.ok(list.length >= 4, `expected >= 4 problems, got ${list.length}`)
    assert.ok(list.some((p) => p.entityId === ids.settings && p.path === 'tabH'))
    assert.ok(list.some((p) => p.entityId === ids.settings && p.path === 'shortcutOverrides'))
    assert.ok(list.some((p) => p.entityId === ids.formulaSheet && p.path === 'curves.outExpo'))
    assert.ok(list.some((p) => p.entityId === ids.stage && p.path.includes('activeTabIndex')))
    const prompt = problems.formatFixPrompt()
    assert.match(prompt, /horizon:settings:default/)
    assert.match(prompt, /horizon:formula-sheet:default/)
    assert.match(prompt, /do not patch Stage\.svelte/)

    // 3. Fix remote rows on Hub -> pull applies all and auto-clears problems!
    hub.entities.set(ids.settings, {
      id: ids.settings,
      type: 'HorizonSettings',
      attrs: { settings: { material: 'solid', tabH: 28, shortcutOverrides: { 'commandPalette.toggle': 'Mod+K' } } }
    })
    hub.entities.set(ids.formulaSheet, {
      id: ids.formulaSheet,
      type: 'HorizonFormulaSheet',
      attrs: { overrides: { 'curves.snappy': '$t' } }
    })
    hub.entities.set(ids.desk(0), {
      id: ids.desk(0),
      type: 'HorizonDesk',
      attrs: { index: 0, name: 'Coding', icon: 'code', layout: { root: { id: 'p-1', tabs: ['v-1', 'v-2'], activeTabIndex: 1 } } }
    })

    const goodPull = await store.pull()
    assert.equal(goodPull.ok, true)
    assert.equal(goodPull.pulled.settings, true)
    assert.equal(goodPull.pulled.formulas, true)
    assert.equal(goodPull.pulled.stage, true)
    assert.equal(settings.material, 'solid')
    assert.equal(settings.tabH, 28)
    assert.equal(settings.shortcutOverrides['commandPalette.toggle'], 'Mod+K')
    assert.deepEqual(formulas, { 'curves.snappy': '$t' })
    assert.equal(stage.deskNames[0], 'Coding')
    assert.equal(problems.count(), 0, 'all remote problems cleared once fixed')

    // 4. Transport failure records warning without losing local state
    store.connect({ url: 'http://127.0.0.1:1', profile: 'default' }, { persist: false })
    const errPull = await store.pull()
    assert.equal(errPull.ok, false)
    assert.ok(problems.list().some((p) => p.code === 'trellisSyncError' && p.severity === 'warning'))
    assert.equal(store.load().deskNames[0], 'Coding', 'local snapshot survives hub outage')
    store.disconnect()
    assert.equal(problems.count(), 0)
  } finally {
    await hub.close()
  }
})

test('StageCommands wires problems.* and trellis.* commands plus MCP trellisSync tool', async () => {
  const hub = await startMockHub()
  try {
    const storage = memStorage()
    const problems = createProblemsStore()
    const localStore = createLocalStageStore({ storage })
    let settings = { material: 'glass', rim: 'hairline', motionTier: 'full', collapseInactiveTabs: true, tabH: 24, shortcutOverrides: {} }
    let problemsOpen = false

    const trellis = createTrellisStageStore({
      localStore,
      storage,
      request: webHttpRequest,
      problems,
      validateSettings: (raw) => applySettingsObject(raw, settings, { iconChoices: ICONS, strict: true }),
      validateFormula: (p, e) => ({ ok: true, path: p, expression: e }),
      validateSnapshot: (c) => validateStageSnapshot(c, { computeLayoutRects, metrics: METRICS }),
      getLocalSettings: () => settings
    })

    const bus = createStageCommandBus({
      problems,
      trellis,
      getIconChoices: () => ICONS,
      getSettings: () => settings,
      applySettings: (next) => { settings = { ...settings, ...next } },
      setShortcutOverrides: (ov) => { settings = { ...settings, shortcutOverrides: ov } },
      isProblemsOpen: () => problemsOpen,
      setProblemsOpen: (v) => { problemsOpen = v }
    })

    // Failed settings.patch auto-reports problem; valid patch auto-clears it
    assert.equal(bus.runCommand('settings.patch', { patch: { tabH: 999 } }).ok, false)
    assert.equal(bus.runCommand('problems.list').data.length, 1)
    assert.equal(bus.runCommand('settings.patch', { patch: { tabH: 28 } }).ok, true)
    assert.equal(bus.runCommand('problems.list').data.length, 0)

    // Toggle & clear
    assert.equal(bus.runCommand('problems.toggle').data.open, true)
    assert.equal(problemsOpen, true)
    assert.equal(bus.runCommand('trellis.sync').ok, false, 'not connected yet')
    assert.equal(bus.runCommand('trellis.connect', { url: hub.url }).ok, true)
    assert.equal(bus.runCommand('trellis.status').data.connected, true)

    const synced = await bus.trellisSync('push')
    assert.equal(synced.ok, true)
    assert.equal(synced.pushed.settings, true)
    assert.equal(bus.runCommand('trellis.disconnect').ok, true)
    assert.equal(bus.runCommand('trellis.status').data.connected, false)

    // MCP exposes trellisSync tool
    const listed = (await handle({ method: 'tools/list' })).tools
    assert.ok(listed.some((t) => t.name === 'trellisSync'))
    assert.ok(tools.some((t) => t.name === 'trellisSync'))
  } finally {
    await hub.close()
  }
})
