// TrellisDB Hub client and swappable StageSnapshot adapter (ADR-0002 / ADR-0013 / ADR-0018).
// Local-first over createLocalStageStore(); when connected to a TrellisDB Hub,
// syncs horizon:settings:*, horizon:formula-sheet:*, horizon:stage:*, and horizon:desk:*
// with validate-on-pull safety and structured Problems reporting.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { getStorage, httpRequest } from '#platform'
import { createLocalStageStore } from './stage-store.js'
import { createTrellisStreamManager } from './trellis-stream.js'

export const TRELLIS_CONFIG_KEY = 'horizon-trellis-config:v1'

export function horizonEntityIds(profile = 'default') {
  const p = String(profile || 'default').replace(/[^a-zA-Z0-9_-]/g, '') || 'default'
  return {
    profile: p,
    settings: `horizon:settings:${p}`,
    formulaSheet: `horizon:formula-sheet:${p}`,
    stage: `horizon:stage:${p}`,
    desk: (index) => `horizon:desk:${p}:${index}`
  }
}

export function parseTrellisUrl(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!/^https?:\/\/[^/\s?#]+/i.test(trimmed)) return null
  return trimmed.replace(/\/+$/, '')
}

function readArgValue(args, name) {
  if (!Array.isArray(args)) return null
  const prefix = `${name}=`
  for (let i = 0; i < args.length; i++) {
    const a = String(args[i] ?? '')
    if (a === name && i + 1 < args.length) return String(args[i + 1])
    if (a.indexOf(prefix) === 0) return a.slice(prefix.length)
  }
  return null
}

function parseSearchParams(search) {
  const out = {}
  if (typeof search !== 'string' || !search) return out
  const clean = search.charAt(0) === '?' ? search.slice(1) : search
  if (!clean) return out
  const parts = clean.split('&')
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i].indexOf('=')
    if (eq === -1) continue
    const k = decodeURIComponent(parts[i].slice(0, eq).replace(/\+/g, ' '))
    const v = decodeURIComponent(parts[i].slice(eq + 1).replace(/\+/g, ' '))
    out[k] = v
  }
  return out
}

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function normalizeStreamMode(raw) {
  if (raw === true || raw === '1' || raw === 'sse') return 'sse'
  if (raw === 'ws') return 'ws'
  return 'off'
}

function normalizeConfig(raw) {
  if (!isPlainObject(raw)) return null
  const url = parseTrellisUrl(raw.url)
  if (!url) return null
  const cfg = {
    url,
    profile: typeof raw.profile === 'string' && raw.profile.trim() ? raw.profile.trim() : 'default'
  }
  if (typeof raw.apiKey === 'string' && raw.apiKey.trim()) cfg.apiKey = raw.apiKey.trim()
  if (typeof raw.lane === 'string' && raw.lane.trim()) cfg.lane = raw.lane.trim()
  if (Number.isFinite(raw.pollMs) && raw.pollMs > 0) cfg.pollMs = Math.round(raw.pollMs)
  const stream = normalizeStreamMode(raw.stream)
  if (stream !== 'off') cfg.stream = stream
  if (typeof raw.streamUrl === 'string' && raw.streamUrl.trim()) cfg.streamUrl = raw.streamUrl.trim()
  return cfg
}

export function saveTrellisConfig(cfg, storage = getStorage()) {
  const norm = normalizeConfig(cfg)
  if (!norm || !storage) return false
  try {
    storage.setItem(TRELLIS_CONFIG_KEY, JSON.stringify(norm))
    return true
  } catch {
    return false
  }
}

export function clearTrellisConfig(storage = getStorage()) {
  if (!storage) return false
  try {
    storage.removeItem(TRELLIS_CONFIG_KEY)
    return true
  } catch {
    return false
  }
}

export function resolveTrellisConfig(opts = {}) {
  const args = opts.launchArgs
  const argUrl = readArgValue(args, '--trellis-hub')
  if (argUrl) {
    const pollRaw = Number(readArgValue(args, '--trellis-poll'))
    const norm = normalizeConfig({
      url: argUrl,
      apiKey: readArgValue(args, '--trellis-key') ?? undefined,
      lane: readArgValue(args, '--trellis-lane') ?? undefined,
      profile: readArgValue(args, '--trellis-profile') ?? 'default',
      pollMs: Number.isFinite(pollRaw) && pollRaw > 0 ? pollRaw : undefined,
      stream: readArgValue(args, '--trellis-stream') ?? undefined,
      streamUrl: readArgValue(args, '--trellis-stream-url') ?? undefined
    })
    if (norm) return norm
  }

  const params = parseSearchParams(opts.search)
  if (params.trellisHub) {
    const pollRaw = Number(params.trellisPoll)
    const norm = normalizeConfig({
      url: params.trellisHub,
      apiKey: params.trellisKey || undefined,
      lane: params.trellisLane || undefined,
      profile: params.trellisProfile || 'default',
      pollMs: Number.isFinite(pollRaw) && pollRaw > 0 ? pollRaw : undefined,
      stream: params.trellisStream || undefined,
      streamUrl: params.trellisStreamUrl || undefined
    })
    if (norm) return norm
  }

  const globalCfg = normalizeConfig(opts.globalConfig)
  if (globalCfg) return globalCfg

  const storage = opts.storage ?? getStorage()
  if (storage) {
    try {
      const text = storage.getItem(TRELLIS_CONFIG_KEY)
      if (text) return normalizeConfig(JSON.parse(text))
    } catch {
      /* ignore corrupt config */
    }
  }
  return null
}

function normalizeEntityPayload(body) {
  const ent = body && body.data !== undefined ? body.data : body
  if (!isPlainObject(ent)) return null
  const attrs = {}
  if (Array.isArray(ent.facts)) {
    for (let i = 0; i < ent.facts.length; i++) {
      const f = ent.facts[i]
      if (f && typeof f.a === 'string') attrs[f.a] = f.v
    }
  } else if (isPlainObject(ent.attributes)) {
    const keys = Object.keys(ent.attributes)
    for (let i = 0; i < keys.length; i++) attrs[keys[i]] = ent.attributes[keys[i]]
  } else {
    const keys = Object.keys(ent)
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]
      if (k !== 'id' && k !== 'type') attrs[k] = ent[k]
    }
  }
  delete attrs.type
  return {
    id: typeof ent.id === 'string' ? ent.id : null,
    type: typeof ent.type === 'string' ? ent.type : undefined,
    attrs
  }
}

function extractErrorMessage(res, fallback) {
  if (res && res.error) return res.error
  if (res && isPlainObject(res.json)) {
    if (typeof res.json.message === 'string' && res.json.message) return res.json.message
    if (typeof res.json.error === 'string' && res.json.error) return res.json.error
  }
  if (res && typeof res.text === 'string' && res.text.trim()) return res.text.trim().slice(0, 200)
  return fallback
}

export function createTrellisHubClient(opts = {}) {
  const base = parseTrellisUrl(opts.url)
  if (!base) throw new Error(`Invalid Trellis Hub URL: ${String(opts.url)}`)
  const apiKey = typeof opts.apiKey === 'string' && opts.apiKey.trim() ? opts.apiKey.trim() : null
  const lane = typeof opts.lane === 'string' && opts.lane.trim() ? opts.lane.trim() : null
  const request = typeof opts.request === 'function' ? opts.request : httpRequest

  function buildHeaders() {
    const h = { 'content-type': 'application/json' }
    if (apiKey) h.authorization = `Bearer ${apiKey}`
    if (lane) h['x-trellis-lane'] = lane
    return h
  }

  async function getEntity(id) {
    const res = await request({
      url: `${base}/entities/${encodeURIComponent(id)}`,
      method: 'GET',
      headers: buildHeaders()
    })
    if (res.status === 404) {
      return { ok: true, found: false, entity: null, status: 404 }
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status || 0,
        error: extractErrorMessage(res, `GET /entities/${id} failed (${res.status || 0})`)
      }
    }
    const entity = normalizeEntityPayload(res.json)
    if (!entity) {
      return { ok: false, status: res.status, error: `Malformed entity payload for ${id}` }
    }
    if (!entity.id) entity.id = id
    return { ok: true, found: true, entity, status: res.status }
  }

  async function upsertEntity(rec) {
    const id = rec && rec.id
    const type = rec && rec.type
    const attrs = isPlainObject(rec && rec.attrs) ? rec.attrs : {}
    if (!id || !type) {
      return { ok: false, status: 0, error: 'upsertEntity requires id and type' }
    }
    const put = await request({
      url: `${base}/entities/${encodeURIComponent(id)}`,
      method: 'PUT',
      headers: buildHeaders(),
      body: JSON.stringify(attrs)
    })
    if (put.ok) return { ok: true, status: put.status, id }
    if (put.status !== 404) {
      return {
        ok: false,
        status: put.status || 0,
        error: extractErrorMessage(put, `PUT /entities/${id} failed (${put.status || 0})`)
      }
    }
    const post = await request({
      url: `${base}/entities`,
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify({ id, type, attributes: attrs })
    })
    if (post.ok) return { ok: true, status: post.status, id }
    return {
      ok: false,
      status: post.status || 0,
      error: extractErrorMessage(post, `POST /entities (${id}) failed (${post.status || 0})`)
    }
  }

  async function deleteEntity(id) {
    const res = await request({
      url: `${base}/entities/${encodeURIComponent(id)}`,
      method: 'DELETE',
      headers: buildHeaders()
    })
    if (res.ok || res.status === 404) return { ok: true, status: res.status }
    return {
      ok: false,
      status: res.status || 0,
      error: extractErrorMessage(res, `DELETE /entities/${id} failed (${res.status || 0})`)
    }
  }

  async function listEntities(listOpts = {}) {
    const limit = Number.isInteger(listOpts.limit) ? listOpts.limit : 500
    const offset = Number.isInteger(listOpts.offset) ? listOpts.offset : 0
    const query = []
    if (listOpts.type) query.push(`type=${encodeURIComponent(listOpts.type)}`)
    query.push(`limit=${limit}`)
    query.push(`offset=${offset}`)
    const res = await request({
      url: `${base}/entities?${query.join('&')}`,
      method: 'GET',
      headers: buildHeaders()
    })
    if (!res.ok) {
      return {
        ok: false,
        status: res.status || 0,
        items: [],
        error: extractErrorMessage(res, `GET /entities failed (${res.status || 0})`)
      }
    }
    const body = res.json
    const rawItems = Array.isArray(body && body.data) ? body.data : Array.isArray(body) ? body : []
    const items = []
    for (let i = 0; i < rawItems.length; i++) {
      const ent = normalizeEntityPayload(rawItems[i])
      if (ent && ent.id) items.push(ent)
    }
    return { ok: true, status: res.status, items }
  }

  return {
    url: base,
    apiKey,
    lane,
    getEntity,
    upsertEntity,
    deleteEntity,
    listEntities
  }
}

function stableJson(v) {
  try {
    return JSON.stringify(v)
  } catch {
    return ''
  }
}

export function createTrellisStageStore(opts = {}) {
  const localStore = opts.localStore ?? createLocalStageStore({ storage: opts.storage, key: opts.key })
  const storage = opts.storage ?? getStorage()
  const request = opts.request ?? httpRequest
  const problems = opts.problems ?? null
  const listeners = new Set()
  const statusListeners = new Set()
  const setIntervalFn = opts.setInterval ?? globalThis.setInterval
  const clearIntervalFn = opts.clearInterval ?? globalThis.clearInterval
  const setTimeoutFn = opts.setTimeout ?? globalThis.setTimeout
  const clearTimeoutFn = opts.clearTimeout ?? globalThis.clearTimeout
  const clientId =
    typeof opts.clientId === 'string' && opts.clientId.trim()
      ? opts.clientId.trim()
      : `horizon-${Math.random().toString(36).slice(2, 10)}`
  const streamDebounceMs =
    Number.isFinite(opts.streamDebounceMs) && opts.streamDebounceMs >= 0 ? opts.streamDebounceMs : 40
  const fallbackPollMs =
    Number.isFinite(opts.fallbackPollMs) && opts.fallbackPollMs > 0 ? opts.fallbackPollMs : 5000

  let client = null
  let config = null
  let ids = horizonEntityIds('default')
  let pollTimer = null
  let streamManager = null
  let streamPullTimer = null
  let transport = 'offline'
  let streamMode = null
  let reconnectAttempt = 0
  let lastSyncAt = null
  let lastError = null
  let pendingWrites = 0
  let lastPulledHashes = { settings: '', formulas: '', stage: '' }

  function emitStatus() {
    const snap = getStatus()
    statusListeners.forEach((fn) => {
      try {
        fn(snap)
      } catch {
        /* isolate listener errors */
      }
    })
  }

  function emitSnapshot(snap) {
    listeners.forEach((fn) => {
      try {
        fn(snap)
      } catch {
        /* isolate listener errors */
      }
    })
  }

  function reportProblem(p) {
    if (problems && typeof problems.report === 'function') problems.report(p)
  }

  function clearProblemSource(source, entityId = null) {
    if (problems && typeof problems.clearSource === 'function') problems.clearSource(source, entityId)
  }

  function getStatus() {
    return {
      connected: Boolean(client),
      url: config ? config.url : null,
      profile: ids.profile,
      lane: config && config.lane ? config.lane : null,
      transport,
      streamMode,
      reconnectAttempt,
      clientId,
      lastSyncAt,
      lastError,
      pendingWrites,
      entities: {
        settings: ids.settings,
        formulaSheet: ids.formulaSheet,
        stage: ids.stage,
        deskPrefix: `horizon:desk:${ids.profile}:`
      }
    }
  }

  function isHorizonEntityId(entityId) {
    if (typeof entityId !== 'string' || !entityId) return false
    return (
      entityId === ids.settings ||
      entityId === ids.formulaSheet ||
      entityId === ids.stage ||
      entityId.indexOf(`horizon:desk:${ids.profile}:`) === 0
    )
  }

  function isRelevantEntityEvent(evt) {
    if (!evt) return false
    const data = isPlainObject(evt.data) ? evt.data : isPlainObject(evt) ? evt : null
    const evtClientId = (data && data.clientId) || evt.clientId || null
    if (evtClientId && evtClientId === clientId) return false
    const entityId = (data && (data.entityId || data.id)) || evt.entityId || evt.id || null
    if (typeof entityId === 'string' && entityId) {
      return isHorizonEntityId(entityId)
    }
    if (data && isPlainObject(data.entities)) {
      const keys = Object.keys(data.entities)
      for (let i = 0; i < keys.length; i++) {
        if (isHorizonEntityId(keys[i])) return true
      }
      return false
    }
    return true
  }

  function stopStream() {
    if (streamPullTimer !== null) {
      clearTimeoutFn(streamPullTimer)
      streamPullTimer = null
    }
    if (streamManager) {
      streamManager.stop()
      streamManager = null
    }
    streamMode = null
    reconnectAttempt = 0
  }

  function scheduleStreamPull() {
    if (!client) return
    if (streamDebounceMs === 0) {
      void pull()
      return
    }
    if (streamPullTimer !== null) clearTimeoutFn(streamPullTimer)
    streamPullTimer = setTimeoutFn(() => {
      streamPullTimer = null
      if (client) void pull()
    }, streamDebounceMs)
  }

  function stopPolling() {
    if (pollTimer !== null) {
      clearIntervalFn(pollTimer)
      pollTimer = null
    }
  }

  function startPolling(ms) {
    stopPolling()
    const interval = Number(ms)
    if (!Number.isFinite(interval) || interval <= 0 || !client) return false
    pollTimer = setIntervalFn(() => {
      if (client) void pull()
    }, interval)
    if (!streamManager) transport = 'polling'
    emitStatus()
    return true
  }

  function disconnect() {
    stopStream()
    stopPolling()
    client = null
    config = null
    transport = 'offline'
    lastError = null
    pendingWrites = 0
    lastPulledHashes = { settings: '', formulas: '', stage: '' }
    clearTrellisConfig(storage)
    clearProblemSource('trellis', 'trellis:hub')
    emitStatus()
    return { ok: true, status: getStatus() }
  }

  function connect(rawCfg, connectOpts = {}) {
    const norm = normalizeConfig(rawCfg)
    if (!norm) {
      const msg = `Invalid Trellis Hub URL: ${String(rawCfg && rawCfg.url)}`
      return { ok: false, error: msg, status: getStatus() }
    }
    stopStream()
    stopPolling()
    config = norm
    ids = horizonEntityIds(norm.profile)
    client = createTrellisHubClient({
      url: norm.url,
      apiKey: norm.apiKey,
      lane: norm.lane,
      request
    })
    transport = 'manual'
    lastError = null
    lastPulledHashes = { settings: '', formulas: '', stage: '' }
    if (connectOpts.persist !== false) saveTrellisConfig(norm, storage)
    if (norm.stream === 'sse' || norm.stream === 'ws') {
      streamMode = norm.stream
      const streamHeaders = {}
      if (norm.apiKey) streamHeaders.authorization = `Bearer ${norm.apiKey}`
      if (norm.lane) streamHeaders['x-trellis-lane'] = norm.lane
      const targetUrl = norm.streamUrl || (norm.stream === 'ws' ? norm.url : `${norm.url}/events`)
      streamManager = createTrellisStreamManager({
        mode: norm.stream,
        url: targetUrl,
        headers: streamHeaders,
        peerId: clientId,
        initialBackoffMs: opts.initialBackoffMs,
        maxBackoffMs: opts.maxBackoffMs,
        setTimeoutFn,
        clearTimeoutFn,
        transportFactory: opts.streamTransportFactory,
        fetchImpl: opts.fetchImpl,
        readEventsImpl: opts.readEventsImpl,
        WebSocketImpl: opts.WebSocketImpl,
        onEvent: (evt) => {
          if (isRelevantEntityEvent(evt)) scheduleStreamPull()
        },
        onStateChange: (st) => {
          transport = st.transport
          reconnectAttempt = st.attempt
          emitStatus()
        },
        onUnsupported: () => {
          streamManager = null
          streamMode = null
          transport = 'polling'
          startPolling(norm.pollMs || fallbackPollMs)
        }
      })
      streamManager.start()
    } else if (norm.pollMs) {
      startPolling(norm.pollMs)
    }
    emitStatus()
    return { ok: true, status: getStatus() }
  }

  async function pushStage(state) {
    if (!client || !state) return { ok: false, skipped: true }
    const desks = Array.isArray(state.desks) ? state.desks : []
    const deskNames = Array.isArray(state.deskNames) ? state.deskNames : []
    const deskIcons = Array.isArray(state.deskIcons) ? state.deskIcons : []
    const deskIds = []
    pendingWrites += 1 + desks.length
    emitStatus()
    try {
      for (let i = 0; i < desks.length; i++) {
        const deskId = ids.desk(i)
        deskIds.push(deskId)
        const res = await client.upsertEntity({
          id: deskId,
          type: 'HorizonDesk',
          attrs: {
            index: i,
            name: deskNames[i] ?? `Workspace ${i + 1}`,
            icon: deskIcons[i] ?? 'layers',
            layout: desks[i]
          }
        })
        if (!res.ok) {
          throw new Error(res.error || `Failed to push ${deskId}`)
        }
        pendingWrites = Math.max(0, pendingWrites - 1)
      }
      const stageAttrs = {
        version: state.version ?? 1,
        activeDesk: Number.isInteger(state.activeDesk) ? state.activeDesk : 0,
        deskIds,
        deskNames,
        deskIcons,
        groupLayouts: state.groupLayouts ?? {},
        pinConfig: state.pinConfig ?? { root: null },
        viewTitles: state.viewTitles ?? {},
        viewIcons: state.viewIcons ?? {},
        viewFavicons: state.viewFavicons ?? {},
        railLenses: state.railLenses ?? [],
        activeLens: state.activeLens ?? 'workbench',
        sidebarLens: state.sidebarLens ?? state.activeLens ?? 'workbench',
        material: state.material ?? 'glass',
        rim: state.rim ?? 'hairline',
        motionTier: state.motionTier ?? 'full',
        collapseInactiveTabs: state.collapseInactiveTabs !== undefined ? Boolean(state.collapseInactiveTabs) : true,
        collapseAllTabs: Boolean(state.collapseAllTabs),
        clientId,
        updatedAt: Date.now()
      }
      const stageRes = await client.upsertEntity({
        id: ids.stage,
        type: 'HorizonStage',
        attrs: stageAttrs
      })
      if (!stageRes.ok) {
        throw new Error(stageRes.error || `Failed to push ${ids.stage}`)
      }
      pendingWrites = Math.max(0, pendingWrites - 1)
      lastSyncAt = Date.now()
      lastError = null
      clearProblemSource('trellis', 'trellis:hub')
      emitStatus()
      return { ok: true, deskIds, stageId: ids.stage }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      pendingWrites = 0
      lastError = message
      reportProblem({
        source: 'trellis',
        severity: 'warning',
        code: 'trellisSyncError',
        entityId: 'trellis:hub',
        path: ids.stage,
        message,
        fixHint: 'Check that the TrellisDB Hub is reachable and the URL/API key are valid.'
      })
      emitStatus()
      return { ok: false, error: message }
    }
  }

  async function pushSettings(settingsObj) {
    if (!client || !isPlainObject(settingsObj)) return { ok: false, skipped: true }
    pendingWrites += 1
    emitStatus()
    try {
      const res = await client.upsertEntity({
        id: ids.settings,
        type: 'HorizonSettings',
        attrs: {
          version: 1,
          settings: settingsObj,
          clientId,
          updatedAt: Date.now()
        }
      })
      pendingWrites = Math.max(0, pendingWrites - 1)
      if (!res.ok) throw new Error(res.error || `Failed to push ${ids.settings}`)
      lastSyncAt = Date.now()
      lastError = null
      clearProblemSource('trellis', 'trellis:hub')
      emitStatus()
      return { ok: true, id: ids.settings }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      pendingWrites = Math.max(0, pendingWrites - 1)
      lastError = message
      reportProblem({
        source: 'trellis',
        severity: 'warning',
        code: 'trellisSyncError',
        entityId: 'trellis:hub',
        path: ids.settings,
        message,
        fixHint: 'Check that the TrellisDB Hub is reachable.'
      })
      emitStatus()
      return { ok: false, error: message }
    }
  }

  async function pushFormulas(overridesMap, revision = 0) {
    if (!client) return { ok: false, skipped: true }
    pendingWrites += 1
    emitStatus()
    try {
      const res = await client.upsertEntity({
        id: ids.formulaSheet,
        type: 'HorizonFormulaSheet',
        attrs: {
          version: 1,
          dialect: 'kernel-fn',
          revision,
          overrides: isPlainObject(overridesMap) ? overridesMap : {},
          clientId,
          updatedAt: Date.now()
        }
      })
      pendingWrites = Math.max(0, pendingWrites - 1)
      if (!res.ok) throw new Error(res.error || `Failed to push ${ids.formulaSheet}`)
      lastSyncAt = Date.now()
      lastError = null
      clearProblemSource('trellis', 'trellis:hub')
      emitStatus()
      return { ok: true, id: ids.formulaSheet }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      pendingWrites = Math.max(0, pendingWrites - 1)
      lastError = message
      reportProblem({
        source: 'trellis',
        severity: 'warning',
        code: 'trellisSyncError',
        entityId: 'trellis:hub',
        path: ids.formulaSheet,
        message,
        fixHint: 'Check that the TrellisDB Hub is reachable.'
      })
      emitStatus()
      return { ok: false, error: message }
    }
  }

  async function pull() {
    if (!client) return { ok: false, error: 'Not connected to a Trellis Hub', status: getStatus() }
    const pulled = { settings: false, formulas: false, stage: false }
    let hadTransportError = false

    const [settingsRes, formulasRes, stageRes] = await Promise.all([
      client.getEntity(ids.settings),
      client.getEntity(ids.formulaSheet),
      client.getEntity(ids.stage)
    ])

    // Check transport failures
    const firstErr = !settingsRes.ok ? settingsRes : !formulasRes.ok ? formulasRes : !stageRes.ok ? stageRes : null
    if (firstErr) {
      hadTransportError = true
      lastError = firstErr.error || 'Trellis Hub request failed'
      reportProblem({
        source: 'trellis',
        severity: 'warning',
        code: 'trellisSyncError',
        entityId: 'trellis:hub',
        path: null,
        message: lastError,
        fixHint: 'Verify the TrellisDB Hub URL is running and accessible.'
      })
    } else {
      lastError = null
      clearProblemSource('trellis', 'trellis:hub')
    }

    // 1. Validate & apply remote settings
    if (settingsRes.ok && settingsRes.found && settingsRes.entity) {
      const attrs = settingsRes.entity.attrs || {}
      const payload = isPlainObject(attrs.settings) ? attrs.settings : attrs
      const cleaned = {}
      const keys = Object.keys(payload)
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i]
        if (k === 'version' || k === 'updatedAt' || k === 'clientId') continue
        cleaned[k] = payload[k]
      }
      if (typeof opts.validateSettings === 'function') {
        const check = opts.validateSettings(cleaned)
        if (!check || !check.ok) {
          const errs = Array.isArray(check && check.errors) && check.errors.length > 0
            ? check.errors
            : [{ path: '$', message: (check && check.error) || 'Invalid remote settings' }]
          for (let i = 0; i < errs.length; i++) {
            reportProblem({
              source: 'trellis',
              severity: 'error',
              code: 'invalidRemoteSettings',
              entityId: ids.settings,
              path: errs[i].path || '$',
              message: errs[i].message || 'Invalid remote settings',
              fixHint: `Fix ${ids.settings} in Trellis Hub (or call runStageCommand settings.patch).`
            })
          }
        } else {
          clearProblemSource('trellis', ids.settings)
          const hash = stableJson(cleaned)
          if (hash !== lastPulledHashes.settings) {
            lastPulledHashes.settings = hash
            opts.onRemoteSettings?.(check.next, check.changedKeys || [])
            pulled.settings = true
          }
        }
      }
    }

    // 2. Validate & apply remote formula sheet (atomic: validate all before applying any)
    if (formulasRes.ok && formulasRes.found && formulasRes.entity) {
      const attrs = formulasRes.entity.attrs || {}
      const overrides = isPlainObject(attrs.overrides) ? attrs.overrides : null
      if (!overrides) {
        reportProblem({
          source: 'trellis',
          severity: 'error',
          code: 'invalidRemoteFormula',
          entityId: ids.formulaSheet,
          path: 'overrides',
          message: 'Remote formula sheet overrides must be an object',
          fixHint: `Update ${ids.formulaSheet} so overrides maps leaf paths to kernel-fn expressions.`
        })
      } else if (typeof opts.validateFormula === 'function') {
        const formulaErrors = []
        const fKeys = Object.keys(overrides)
        for (let i = 0; i < fKeys.length; i++) {
          const fp = fKeys[i]
          const expr = overrides[fp]
          const check = opts.validateFormula(fp, expr)
          if (!check || !check.ok) {
            const msg = (check && check.errors && check.errors[0] && check.errors[0].error) || `Invalid formula at ${fp}`
            formulaErrors.push({ path: fp, message: msg })
          }
        }
        if (formulaErrors.length > 0) {
          for (let i = 0; i < formulaErrors.length; i++) {
            reportProblem({
              source: 'trellis',
              severity: 'error',
              code: 'invalidRemoteFormula',
              entityId: ids.formulaSheet,
              path: formulaErrors[i].path,
              message: formulaErrors[i].message,
              fixHint: `Fix "${formulaErrors[i].path}" in ${ids.formulaSheet} using valid kernel-fn syntax.`
            })
          }
        } else {
          clearProblemSource('trellis', ids.formulaSheet)
          const hash = stableJson(overrides)
          if (hash !== lastPulledHashes.formulas) {
            lastPulledHashes.formulas = hash
            opts.onRemoteFormulas?.(overrides)
            pulled.formulas = true
          }
        }
      }
    }

    // 3. Validate & apply remote stage + referenced horizon:desk:* entities
    if (stageRes.ok && stageRes.found && stageRes.entity) {
      const stageAttrs = stageRes.entity.attrs || {}
      const deskIds = Array.isArray(stageAttrs.deskIds) ? stageAttrs.deskIds : []
      let desks = Array.isArray(stageAttrs.desks) ? stageAttrs.desks.slice() : []
      let deskNames = Array.isArray(stageAttrs.deskNames) ? stageAttrs.deskNames.slice() : []
      let deskIcons = Array.isArray(stageAttrs.deskIcons) ? stageAttrs.deskIcons.slice() : []
      let deskFetchFailed = false

      if (deskIds.length > 0) {
        const fetchedDesks = []
        const fetchedNames = []
        const fetchedIcons = []
        for (let i = 0; i < deskIds.length; i++) {
          const dRes = await client.getEntity(deskIds[i])
          if (!dRes.ok) {
            deskFetchFailed = true
            hadTransportError = true
            lastError = dRes.error || `Failed to fetch ${deskIds[i]}`
            reportProblem({
              source: 'trellis',
              severity: 'warning',
              code: 'trellisSyncError',
              entityId: 'trellis:hub',
              path: deskIds[i],
              message: lastError,
              fixHint: `Verify ${deskIds[i]} is accessible on the TrellisDB Hub.`
            })
            break
          }
          if (!dRes.found || !dRes.entity) {
            deskFetchFailed = true
            reportProblem({
              source: 'trellis',
              severity: 'error',
              code: 'invalidRemoteStage',
              entityId: ids.stage,
              path: `deskIds[${i}]`,
              message: `Missing desk entity "${deskIds[i]}"`,
              fixHint: `Create ${deskIds[i]} or remove it from ${ids.stage}.deskIds.`
            })
            break
          }
          const da = dRes.entity.attrs || {}
          fetchedDesks.push(isPlainObject(da.layout) ? da.layout : da)
          fetchedNames.push(typeof da.name === 'string' ? da.name : deskNames[i] ?? `Workspace ${i + 1}`)
          fetchedIcons.push(typeof da.icon === 'string' ? da.icon : deskIcons[i] ?? 'layers')
        }
        if (!deskFetchFailed) {
          desks = fetchedDesks
          deskNames = fetchedNames
          deskIcons = fetchedIcons
        }
      }

      if (!deskFetchFailed) {
        const candidate = {
          ...stageAttrs,
          desks,
          deskNames: deskNames.length === desks.length ? deskNames : null,
          deskIcons: deskIcons.length === desks.length ? deskIcons : null
        }
        if (typeof opts.validateSnapshot === 'function') {
          const check = opts.validateSnapshot(candidate)
          if (!check || !check.ok) {
            const errs = Array.isArray(check && check.errors) && check.errors.length > 0
              ? check.errors
              : [{ path: 'desks', message: (check && check.error) || 'Invalid remote stage snapshot' }]
            for (let i = 0; i < errs.length; i++) {
              reportProblem({
                source: 'trellis',
                severity: 'error',
                code: 'invalidRemoteStage',
                entityId: ids.stage,
                path: errs[i].path || 'desks',
                message: errs[i].message || 'Invalid remote stage snapshot',
                fixHint: `Fix the layout tree in ${ids.stage} / horizon:desk:${ids.profile}:*.`
              })
            }
          } else {
            clearProblemSource('trellis', ids.stage)
            const hash = stableJson(check.snapshot)
            if (hash !== lastPulledHashes.stage) {
              lastPulledHashes.stage = hash
              localStore.save(check.snapshot)
              emitSnapshot(check.snapshot)
              opts.onRemoteStage?.(check.snapshot)
              pulled.stage = true
            }
          }
        }
      }
    }

    if (!hadTransportError) lastSyncAt = Date.now()
    emitStatus()
    return {
      ok: !hadTransportError,
      pulled,
      problems: problems ? problems.list() : [],
      status: getStatus()
    }
  }

  async function syncNow(direction = 'both') {
    if (!client) return { ok: false, error: 'Not connected to a Trellis Hub', status: getStatus() }
    const pushed = { stage: false, settings: false, formulas: false }
    let pullResult = null
    if (direction === 'pull' || direction === 'both') {
      pullResult = await pull()
    }
    if (direction === 'push' || direction === 'both') {
      const stageState = typeof opts.getLocalStage === 'function' ? opts.getLocalStage() : localStore.load()
      if (stageState) {
        const sr = await pushStage(stageState)
        pushed.stage = Boolean(sr && sr.ok)
      }
      if (typeof opts.getLocalSettings === 'function') {
        const st = opts.getLocalSettings()
        if (st) {
          const sr = await pushSettings(st)
          pushed.settings = Boolean(sr && sr.ok)
        }
      }
      if (typeof opts.getLocalFormulas === 'function') {
        const f = opts.getLocalFormulas()
        if (f && f.ok && f.sheet) {
          const fr = await pushFormulas(f.sheet.overrides || {}, f.sheet.revision || 0)
          pushed.formulas = Boolean(fr && fr.ok)
        }
      }
    }
    return {
      ok: pullResult ? pullResult.ok && !lastError : !lastError,
      pulled: pullResult ? pullResult.pulled : { settings: false, formulas: false, stage: false },
      pushed,
      problems: problems ? problems.list() : [],
      status: getStatus()
    }
  }

  // Forward localStore subscription updates too.
  localStore.subscribe((snap) => {
    emitSnapshot(snap)
  })

  return {
    load: () => localStore.load(),
    save: (state) => {
      const ok = localStore.save(state)
      if (ok && client) {
        void pushStage(state)
      }
      return ok
    },
    clear: () => {
      lastPulledHashes = { settings: '', formulas: '', stage: '' }
      return localStore.clear()
    },
    subscribe: (fn) => {
      if (typeof fn !== 'function') return () => {}
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    subscribeStatus: (fn) => {
      if (typeof fn !== 'function') return () => {}
      statusListeners.add(fn)
      return () => statusListeners.delete(fn)
    },
    connect,
    disconnect,
    pull,
    pushStage,
    pushSettings,
    pushFormulas,
    syncNow,
    startPolling,
    stopPolling,
    getStatus
  }
}
