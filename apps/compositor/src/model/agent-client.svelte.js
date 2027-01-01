// In-shell turtle-agent client for Horizon Compositor (Qt + Web parity).
// Supports live HTTP + SSE streaming against a running turtle-agent server
// as well as offline local slash commands directly on StageCommands.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import {
  getLaunchArgs,
  getStorageItem,
  httpRequest,
  removeStorageItem,
  setStorageItem
} from '#platform'
import { readEvents } from '@turtle/svelte-qml/net/events.js'

export const AGENT_STORAGE_KEY = 'horizon-agent-config:v1'
export const DEFAULT_AGENT_URL = 'http://127.0.0.1:4318'
export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434'
export const DEFAULT_OLLAMA_MODEL = 'gemma4:e2b'

const MAX_STREAM_CHARS = 400000
const RETRY_MS = 1500
const FLUSH_MS = 33
const UNREACHABLE = 'Can\u2019t reach turtle-agent. Check that it is running.'

function lastItem(list) {
  return list && list.length > 0 ? list[list.length - 1] : undefined
}

function readFlag(args, name) {
  if (!Array.isArray(args)) return ''
  for (let i = 0; i < args.length; i++) {
    const cur = String(args[i] ?? '')
    if (cur === name && i + 1 < args.length) return String(args[i + 1] ?? '')
    if (cur.indexOf(`${name}=`) === 0) return cur.slice(name.length + 1)
  }
  return ''
}

function parseQueryParams(search) {
  const out = {}
  if (typeof search !== 'string' || !search) return out
  const trimmed = search.charAt(0) === '?' ? search.slice(1) : search
  if (!trimmed) return out
  const pairs = trimmed.split('&')
  for (let i = 0; i < pairs.length; i++) {
    const part = pairs[i]
    if (!part) continue
    const eq = part.indexOf('=')
    if (eq === -1) continue
    const key = decodeURIComponent(part.slice(0, eq))
    const val = decodeURIComponent(part.slice(eq + 1))
    out[key] = val
  }
  return out
}

export function normalizeAgentUrl(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  if (trimmed.indexOf('http://') === 0 || trimmed.indexOf('https://') === 0) return trimmed
  return ''
}

function getStoreGet(storage) {
  if (storage && typeof storage.getItem === 'function') return (k) => storage.getItem(k)
  return getStorageItem
}

function getStoreSet(storage) {
  if (storage && typeof storage.setItem === 'function') return (k, v) => storage.setItem(k, v)
  return setStorageItem
}

function getStoreRemove(storage) {
  if (storage && typeof storage.removeItem === 'function') return (k) => storage.removeItem(k)
  return removeStorageItem
}

export function saveAgentUrl(url, storage) {
  const norm = normalizeAgentUrl(url)
  if (!norm) return false
  try {
    getStoreSet(storage)(AGENT_STORAGE_KEY, JSON.stringify({ url: norm }))
    return true
  } catch {
    return false
  }
}

export function clearAgentUrl(storage) {
  try {
    getStoreRemove(storage)(AGENT_STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Resolves turtle-agent connection config in strict precedence order:
 *   1. Launch args (--agent-url / --agent-port / --agent-pair / --agent-token)
 *   2. URL query string (?agentUrl=&agentPair=&agentToken=)
 *   3. globalConfig (globalThis.__TURTLE_AGENT__)
 *   4. Persisted URL in #platform storage (never persists one-time pairing codes)
 */
export function resolveAgentConfig(opts = {}) {
  const args = opts.launchArgs !== undefined ? opts.launchArgs : getLaunchArgs()
  const argUrl = normalizeAgentUrl(readFlag(args, '--agent-url'))
  const argPort = readFlag(args, '--agent-port')
  const argPair = readFlag(args, '--agent-pair')
  const argToken = readFlag(args, '--agent-token')
  const resolvedArgUrl = argUrl || (argPort ? `http://127.0.0.1:${argPort}` : '')
  if (resolvedArgUrl || argPair || argToken) {
    return {
      url: resolvedArgUrl || DEFAULT_AGENT_URL,
      code: argPair,
      token: argToken,
      autoStart: Boolean(resolvedArgUrl || argPair || argToken)
    }
  }

  const q = parseQueryParams(opts.search)
  const qUrl = normalizeAgentUrl(q.agentUrl || '')
  const qPair = q.agentPair || ''
  const qToken = q.agentToken || ''
  if (qUrl || qPair || qToken) {
    return {
      url: qUrl || DEFAULT_AGENT_URL,
      code: qPair,
      token: qToken,
      autoStart: Boolean(qUrl || qPair || qToken)
    }
  }

  const g = opts.globalConfig
  if (g && typeof g === 'object') {
    const gUrl = normalizeAgentUrl(g.url || '')
    const gCode = typeof g.code === 'string' ? g.code : ''
    const gToken = typeof g.token === 'string' ? g.token : ''
    if (gUrl || gCode || gToken) {
      return {
        url: gUrl || DEFAULT_AGENT_URL,
        code: gCode,
        token: gToken,
        autoStart: g.autoStart !== false
      }
    }
  }

  try {
    const raw = getStoreGet(opts.storage)(AGENT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      const sUrl = normalizeAgentUrl(parsed && parsed.url)
      if (sUrl) {
        return { url: sUrl, code: '', token: '', autoStart: false }
      }
    }
  } catch {
    /* ignore malformed stored config */
  }

  return null
}

/**
 * HTTP + SSE transport compatible with turtle-agent's /api/* routes.
 * Uses @turtle/svelte-qml/net/events.js readEvents for Qt + Web parity.
 */
export function createAgentTransport({
  url,
  code = '',
  token: initialToken = '',
  fetchFn = null,
  readEventsImpl = readEvents,
  maxStreamChars = MAX_STREAM_CHARS,
  retryMs = RETRY_MS
}) {
  const baseUrl = normalizeAgentUrl(url)
  const doFetch = typeof fetchFn === 'function' ? fetchFn : (...args) => globalThis.fetch(...args)
  const stopping = new AbortController()
  const signal = stopping.signal
  let streamStop = new AbortController()
  let gen = 0
  let emit = () => {}
  let token = typeof initialToken === 'string' ? initialToken : ''
  let chatId = ''
  let list = []
  let status = 'connecting'

  function makeSignal(extra) {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
      const listSigs = [signal, streamStop.signal]
      if (extra) listSigs.push(extra)
      return AbortSignal.any(listSigs)
    }
    return signal
  }

  async function request(method, path, body, { silent = false } = {}) {
    let error = UNREACHABLE
    try {
      const headers = {}
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      if (token) headers.Authorization = `Bearer ${token}`
      const init = { method, headers, signal }
      if (body !== undefined) init.body = JSON.stringify(body)
      const response = await doFetch(baseUrl + path, init)
      const data = await response.json().catch(() => null)
      if (response.ok) return data ?? {}
      error = (data && data.error) || error
    } catch {
      /* handled below */
    }
    if (!silent && !signal.aborted) {
      emit({ type: 'status', status: chatId ? status : 'error', error })
    }
    return null
  }

  async function refreshList() {
    if (!token || signal.aborted) return
    const data = await request('GET', '/api/chats', undefined, { silent: true })
    if (signal.aborted || !data || !Array.isArray(data.chats)) return
    list = data.chats
    emit({ type: 'chats', chats: list, activeId: chatId })
  }

  async function follow(id, myGen) {
    const full = new AbortController()
    let read = 0
    try {
      const headers = { Accept: 'text/event-stream' }
      if (token) headers.Authorization = `Bearer ${token}`
      const response = await doFetch(`${baseUrl}/api/chats/${id}/events`, {
        headers,
        signal: makeSignal(full.signal)
      })
      if (!response.ok) return false
      await readEventsImpl(response, ({ data }) => {
        if (signal.aborted || myGen !== gen) return
        const event = JSON.parse(data)
        if (event.type !== 'snapshot') read += data.length
        if (event.status) status = event.status
        emit(event)
        if (read > maxStreamChars && status === 'ready') full.abort()
      })
    } catch {
      /* reconnect unless stopped */
    }
    return full.signal.aborted
  }

  async function followLoop(id) {
    const myGen = ++gen
    streamStop.abort()
    streamStop = new AbortController()
    while (!signal.aborted && myGen === gen) {
      const full = await follow(id, myGen)
      if (!full && !signal.aborted && myGen === gen) {
        await new Promise((go) => setTimeout(go, retryMs))
      }
    }
  }

  async function openChat(id) {
    if (!token || !id || signal.aborted) return
    chatId = id
    status = 'connecting'
    emit({ type: 'chats', chats: list, activeId: chatId })
    emit({ type: 'snapshot', messages: [], status: 'connecting', error: null })
    void followLoop(id)
    void refreshList()
  }

  async function createChat() {
    if (!token || signal.aborted) return
    streamStop.abort()
    const made = await request('POST', '/api/chats', {})
    if (!made || !made.chat || !made.chat.id || signal.aborted) return
    chatId = made.chat.id
    emit({ type: 'snapshot', messages: [], status: 'connecting', error: null })
    void followLoop(chatId)
    void refreshList()
  }

  return {
    async start(fn) {
      emit = fn
      if (!baseUrl) {
        emit({ type: 'status', status: 'error', error: 'Invalid turtle-agent URL.' })
        return
      }
      emit({ type: 'status', status, error: null })
      if (!token && code) {
        const auth = await request('POST', '/api/auth/redeem', { code })
        if (!auth || !auth.token) return
        token = auth.token
      }
      const made = await request('POST', '/api/chats', {})
      if (!made || !made.chat || !made.chat.id || signal.aborted) return
      chatId = made.chat.id
      void refreshList()
      await followLoop(chatId)
    },
    async send(text) {
      if (!chatId) return false
      const ok = await request('POST', `/api/chats/${chatId}/messages`, { text, canAsk: true })
      if (ok) void refreshList()
      return Boolean(ok)
    },
    answer(id, answers) {
      if (!chatId) return
      void request('POST', `/api/chats/${chatId}/answers`, answers ? { id, answers } : { id, skip: true })
    },
    cancel() {
      if (!chatId) return
      void request('POST', `/api/chats/${chatId}/cancel`, {})
    },
    open: openChat,
    create: createChat,
    stop() {
      gen += 1
      streamStop.abort()
      stopping.abort()
    }
  }
}

/**
 * Local slash-command runner backed directly by Horizon's StageCommands bus.
 * Enables immediate in-shell dogfooding even when turtle-agent is not running.
 */
export function runLocalSlashCommand(rawText, stageBus) {
  const trimmed = String(rawText ?? '').trim()
  if (!trimmed || trimmed.charAt(0) !== '/') return { handled: false }
  const parts = trimmed.slice(1).split(/\s+/)
  const cmd = String(parts[0] || '').toLowerCase()
  const rest = parts.slice(1)

  if (cmd === 'help') {
    return {
      handled: true,
      ok: true,
      summary: 'Local commands: /desk <single|split|coding|tri-column|grid-2x2> [name], /open <uri> [title], /undo, /redo, /status, /problems, /help'
    }
  }

  if (!stageBus || typeof stageBus.runCommand !== 'function') {
    return { handled: true, ok: false, summary: 'Stage command bus is not available.' }
  }

  if (cmd === 'desk') {
    const preset = rest[0] || 'coding'
    const name = rest.slice(1).join(' ').trim()
    const args = name ? { preset, name } : { preset }
    const res = stageBus.runCommand('desk.applyRecipe', args, { actor: 'user', origin: 'agent-pane' })
    if (!res.ok) return { handled: true, ok: false, summary: res.error?.message || `Failed to apply desk "${preset}".` }
    return {
      handled: true,
      ok: true,
      summary: `Applied desk recipe "${preset}" (${res.data?.paneCount ?? '?'} panes, ${res.data?.tabCount ?? '?'} tabs).`
    }
  }

  if (cmd === 'open') {
    const uri = rest[0] || ''
    if (!uri) return { handled: true, ok: false, summary: 'Usage: /open <uri> [title]' }
    const title = rest.slice(1).join(' ').trim()
    const args = title ? { uri, title } : { uri }
    const res = stageBus.runCommand('entity.open', args, { actor: 'user', origin: 'agent-pane' })
    if (!res.ok) return { handled: true, ok: false, summary: res.error?.message || `Failed to open "${uri}".` }
    return {
      handled: true,
      ok: true,
      summary: res.data?.reused ? `Focused ${res.data.title} (${res.data.uri}).` : `Opened ${res.data?.title || uri} (${res.data?.uri || uri}).`
    }
  }

  if (cmd === 'undo') {
    const res = stageBus.runCommand('stage.undo', {}, { actor: 'user', origin: 'agent-pane' })
    if (!res.ok) return { handled: true, ok: false, summary: res.error?.message || 'Nothing to undo.' }
    return { handled: true, ok: true, summary: `Undid ${res.data?.command || 'last command'}.` }
  }

  if (cmd === 'redo') {
    const res = stageBus.runCommand('stage.redo', {}, { actor: 'user', origin: 'agent-pane' })
    if (!res.ok) return { handled: true, ok: false, summary: res.error?.message || 'Nothing to redo.' }
    return { handled: true, ok: true, summary: `Redid ${res.data?.command || 'command'}.` }
  }

  if (cmd === 'status') {
    const snap = typeof stageBus.getSnapshot === 'function' ? stageBus.getSnapshot() : null
    if (!snap) return { handled: true, ok: false, summary: 'Stage snapshot unavailable.' }
    const desks = Array.isArray(snap.desks) ? snap.desks : []
    const idx = typeof snap.activeDeskIndex === 'number' ? snap.activeDeskIndex : 0
    const active = desks[idx]
    const activeName = (active && active.name) || `Workspace ${idx + 1}`
    return {
      handled: true,
      ok: true,
      summary: `${desks.length} workspace(s) · Active: ${activeName} · rev ${snap.stageRevision ?? 0}`
    }
  }

  if (cmd === 'problems') {
    const res = stageBus.runCommand('problems.list', {}, { actor: 'user', origin: 'agent-pane' })
    const items = res.ok && Array.isArray(res.data) ? res.data : []
    if (items.length === 0) return { handled: true, ok: true, summary: 'No problems reported.' }
    return {
      handled: true,
      ok: true,
      summary: `${items.length} problem(s): ${items.slice(0, 3).map((p) => p.message).join(' · ')}`
    }
  }

  return {
    handled: true,
    ok: false,
    summary: `Unknown command "/${cmd}". Try /help.`
  }
}

const OLLAMA_SYSTEM_PROMPT =
  'You are Turtle agent running inside Horizon Compositor. Be concise. ' +
  'Use the provided tools to inspect or modify the workspace (apply desk recipes, open entity URIs, tune geometry/motion formulas, or undo).'

const OLLAMA_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'stage_snapshot',
      description: 'Read current workspaces, active desk, panes, tabs, and stage revision.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'entity_resolve',
      description: 'Search open tabs, commands, Trellis entities, and workspace files.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query (optional @, >, # prefix).' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'desk_apply_recipe',
      description: 'Apply a declarative desk layout preset (single, split, coding, tri-column, grid-2x2).',
      parameters: {
        type: 'object',
        properties: {
          preset: { type: 'string', enum: ['single', 'split', 'coding', 'tri-column', 'grid-2x2'] },
          name: { type: 'string' },
          createWorkspace: { type: 'boolean' }
        },
        required: ['preset']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'entity_open',
      description: 'Open, split, or pin a URI-addressed entity (trellis://..., file://..., agent://...).',
      parameters: {
        type: 'object',
        properties: {
          uri: { type: 'string' },
          title: { type: 'string' },
          action: { type: 'string', enum: ['open', 'split', 'pin'] }
        },
        required: ['uri']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'formula_set',
      description: 'Update a live curve, tree, or geometry formula (e.g. geometry.radiusLayer2, geometry.gap).',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          expression: { type: 'string' }
        },
        required: ['path', 'expression']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'stage_undo',
      description: 'Undo the last reversible stage mutation.',
      parameters: { type: 'object', properties: {} }
    }
  }
]

const READ_ONLY_OLLAMA_TOOLS = { stage_snapshot: true, entity_resolve: true }
const GATED_OLLAMA_TOOLS = {
  desk_apply_recipe: true,
  entity_open: true,
  formula_set: true,
  stage_undo: true
}
const OLLAMA_TOOL_COMMANDS = {
  entity_resolve: 'entity.resolve',
  desk_apply_recipe: 'desk.applyRecipe',
  entity_open: 'entity.open',
  formula_set: 'formula.set',
  stage_undo: 'stage.undo'
}

export const OLLAMA_MAX_STEPS = 6
export const OLLAMA_STEP_LIMIT_NOTICE =
  `Stopped after ${OLLAMA_MAX_STEPS} tool steps so the turn stays bounded. Ask me to continue if you want more.`
export const AGENT_LOG_STORAGE_KEY = 'horizon-agent-log:v1'
export const OLLAMA_MAX_RESULT_CHARS = 6000
export const OLLAMA_INTERRUPTED_NOTICE =
  'The previous turn was interrupted when Horizon reloaded. Check the stage before continuing.'
const OLLAMA_MAX_SNAPSHOT_ENTRIES = 40
const OLLAMA_MAX_OLD_TOOL_CHARS = 400
const OLLAMA_MAX_LOG_ENTRIES = 120

function ollamaResultText(result) {
  if (typeof result === 'string') return result
  try {
    return JSON.stringify(result)
  } catch {
    return String(result)
  }
}

function clipResultText(name, raw) {
  const text = typeof raw === 'string' ? raw : ollamaResultText(raw)
  if (text.length <= OLLAMA_MAX_RESULT_CHARS) return text
  const suffix = `\n[Truncated: full ${name} result was ${text.length} characters. Ask for a narrower query or call the tool again if you need more.]`
  const room = Math.max(0, OLLAMA_MAX_RESULT_CHARS - suffix.length)
  return text.slice(0, room) + suffix
}

const OLLAMA_MAX_VIEW_VALUE_CHARS = 80

function clipViewMap(map, maxEntries = OLLAMA_MAX_SNAPSHOT_ENTRIES) {
  const src = map && typeof map === 'object' ? map : {}
  const keys = Object.keys(src)
  const limit = Math.min(keys.length, Math.max(0, maxEntries))
  const out = {}
  for (let i = 0; i < limit; i++) {
    const key = keys[i]
    const val = src[key]
    if (typeof val === 'string' && val.length > OLLAMA_MAX_VIEW_VALUE_CHARS) {
      out[key] = val.slice(0, OLLAMA_MAX_VIEW_VALUE_CHARS) + '...'
    } else {
      out[key] = val
    }
  }
  return { value: out, omitted: keys.length - limit }
}

function readStageRevision(stageBus) {
  if (!stageBus) return null
  try {
    if (typeof stageBus.getRevision === 'function') {
      const rev = stageBus.getRevision()
      if (Number.isInteger(rev)) return rev
    }
    if (typeof stageBus.getSnapshot === 'function') {
      const snap = stageBus.getSnapshot()
      if (snap && Number.isInteger(snap.stageRevision)) return snap.stageRevision
    }
  } catch {
    /* revision stays unknown */
  }
  return null
}

function previewGatedTool(name, args, stageBus) {
  if (!stageBus) return { ok: false, error: 'Stage command bus unavailable' }
  const cmd = OLLAMA_TOOL_COMMANDS[name]
  if (!cmd) return { ok: false, error: `Unknown tool "${name}"` }
  const revision = readStageRevision(stageBus)
  try {
    const res = stageBus.runCommand(cmd, args || {}, { actor: 'ollama', origin: 'agent-pane', dryRun: true })
    if (!res || !res.ok) {
      return { ok: false, error: (res && res.error && res.error.message) || `Command ${cmd} failed validation` }
    }
    return { ok: true, command: cmd, data: res.data || {}, revision }
  } catch (error) {
    return { ok: false, error: `Command ${cmd} failed: ${error?.message || error}` }
  }
}

function describeToolPreview(name, args, preview) {
  const data = preview.data || {}
  if (name === 'desk_apply_recipe') {
    const parts = [`Preset ${data.preset || args.preset || '(none)'}`]
    if (Number.isInteger(data.paneCount)) parts.push(`${data.paneCount} panes, ${data.tabCount ?? 0} tabs`)
    if (args.name) parts.push(`workspace "${args.name}"`)
    if (data.createWorkspace || args.createWorkspace) parts.push('new workspace')
    return parts.join(' · ')
  }
  if (name === 'entity_open') {
    const action = data.action || args.action || 'open'
    const title = data.title || args.title || args.uri || ''
    return `${action} ${title} (${data.uri || args.uri || ''})`
  }
  if (name === 'formula_set') {
    return `${data.path || args.path} = ${data.expression || args.expression}`
  }
  if (name === 'stage_undo') {
    return data.command ? `undo last command: ${data.command}` : 'undo last reversible stage command'
  }
  return JSON.stringify(args || {})
}

function executeOllamaTool(name, args, stageBus, opts = {}) {
  if (!stageBus) return { ok: false, result: 'Stage command bus unavailable' }
  if (name === 'stage_snapshot') {
    const snap = typeof stageBus.getSnapshot === 'function' ? stageBus.getSnapshot() : null
    if (!snap) return { ok: false, result: 'Snapshot unavailable' }
    const desks = Array.isArray(snap.desks) ? snap.desks : []
    const active = snap.activeDesk ?? snap.activeDeskIndex ?? 0
    const deskName = (snap.deskNames && snap.deskNames[active]) || `Workspace ${active + 1}`
    let limit = OLLAMA_MAX_SNAPSHOT_ENTRIES
    let payload = null
    for (let attempt = 0; attempt < 6; attempt++) {
      const titles = clipViewMap(snap.viewTitles, limit)
      const uris = clipViewMap(snap.viewUris, limit)
      payload = {
        workspaceCount: desks.length,
        activeDesk: active,
        activeName: deskName,
        stageRevision: snap.stageRevision ?? 0,
        viewTitles: titles.value,
        viewUris: uris.value
      }
      if (titles.omitted > 0) payload.viewTitlesOmitted = titles.omitted
      if (uris.omitted > 0) payload.viewUrisOmitted = uris.omitted
      if (JSON.stringify(payload).length <= OLLAMA_MAX_RESULT_CHARS) break
      limit = Math.max(2, Math.floor(limit / 2))
    }
    return { ok: true, result: JSON.stringify(payload) }
  }
  const cmd = OLLAMA_TOOL_COMMANDS[name]
  if (!cmd) return { ok: false, result: `Unknown tool "${name}"` }
  try {
    const callOpts = { actor: 'ollama', origin: 'agent-pane' }
    if (Number.isInteger(opts.expectedRevision)) callOpts.expectedRevision = opts.expectedRevision
    const res = stageBus.runCommand(cmd, args || {}, callOpts)
    if (!res || !res.ok) {
      return { ok: false, result: (res && res.error && res.error.message) || `Command ${cmd} failed` }
    }
    return { ok: true, result: JSON.stringify(res.data ?? { ok: true }) }
  } catch (error) {
    return { ok: false, result: `Command ${cmd} failed: ${error?.message || error}` }
  }
}

/**
 * Local zero-auth Ollama transport (default: gemma4:e2b on http://127.0.0.1:11434)
 * wired directly to Horizon's StageCommands bus with inline Approve/Deny gating.
 */
export function createOllamaTransport({
  url = DEFAULT_OLLAMA_URL,
  model = DEFAULT_OLLAMA_MODEL,
  stageBus = null,
  storage = undefined,
  requestFn = httpRequest,
  silentProbe = false
} = {}) {
  const baseUrl = normalizeAgentUrl(url) || DEFAULT_OLLAMA_URL
  const localStore = storage ? null : new Map()
  const fallbackStore = localStore
    ? {
        getItem: (k) => (localStore.has(k) ? localStore.get(k) : null),
        setItem: (k, v) => { localStore.set(k, String(v)) },
        removeItem: (k) => { localStore.delete(k) }
      }
    : storage
  const storeGet = getStoreGet(fallbackStore)
  const storeSet = getStoreSet(fallbackStore)
  const storeRemove = getStoreRemove(fallbackStore)
  let activeModel = typeof model === 'string' && model.trim() ? model.trim() : DEFAULT_OLLAMA_MODEL
  let emit = () => {}
  let stopped = false
  let msgSeq = 0
  let uiMessages = []
  let history = [{ role: 'system', content: OLLAMA_SYSTEM_PROMPT }]
  let pendingApproval = null
  let activeTurn = null
  let logEntries = []
  let logSeq = 0
  let logEpoch = 0

  function emitUiMessage(msg) {
    let idx = -1
    for (let i = 0; i < uiMessages.length; i++) {
      if (uiMessages[i].id === msg.id) { idx = i; break }
    }
    if (idx < 0) uiMessages = [...uiMessages, msg]
    else uiMessages[idx] = msg
    emit({ type: 'message', message: msg })
  }

  function loadLogEntries() {
    try {
      const raw = storeGet(AGENT_LOG_STORAGE_KEY)
      if (!raw || typeof raw !== 'string') return []
      const parsed = JSON.parse(raw)
      const list = parsed && Array.isArray(parsed.entries) ? parsed.entries : Array.isArray(parsed) ? parsed : []
      const out = []
      for (let i = 0; i < list.length; i++) {
        const entry = list[i]
        if (entry && typeof entry === 'object' && typeof entry.kind === 'string') out.push(entry)
      }
      return out
    } catch {
      return []
    }
  }

  function saveLogEntries() {
    try {
      storeSet(AGENT_LOG_STORAGE_KEY, JSON.stringify({ version: 1, entries: logEntries }))
    } catch {
      /* storage full or unavailable: the live turn keeps running */
    }
  }

  function pushLogEntry(kind, payload) {
    const entry = { seq: ++logSeq, ts: Date.now(), kind, ...payload }
    logEntries.push(entry)
    if (logEntries.length > OLLAMA_MAX_LOG_ENTRIES) {
      logEntries.splice(0, logEntries.length - OLLAMA_MAX_LOG_ENTRIES)
    }
    saveLogEntries()
    return entry
  }

  function appendTurnLog(turn, kind, payload) {
    if (!turn || turn.epoch !== logEpoch) return null
    return pushLogEntry(kind, payload)
  }

  function restoreState() {
    const entries = loadLogEntries()
    logEntries = []
    logSeq = 0
    uiMessages = []
    history = [{ role: 'system', content: OLLAMA_SYSTEM_PROMPT }]
    msgSeq = 0
    if (entries.length === 0) return { messages: [], interrupted: false }

    const byId = {}
    const qParts = []
    let openAssistant = null
    let openTurnId = null
    let maxSeq = 0

    function bumpSeq(value) {
      if (typeof value !== 'string') return
      const match = /-(\d+)$/.exec(value)
      if (!match) return
      const n = parseInt(match[1], 10)
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n
    }

    function ensureMessage(id, role) {
      if (byId[id]) return byId[id]
      const msg = { id, role, parts: [] }
      byId[id] = msg
      uiMessages.push(msg)
      bumpSeq(id)
      return msg
    }

    function finalizeOpenAssistant(reason) {
      if (!openAssistant) return
      for (let i = 0; i < openAssistant.calls.length; i++) {
        const call = openAssistant.calls[i]
        if (call.answered) continue
        call.answered = true
        if (openAssistant.msg) {
          openAssistant.msg.parts.push({
            type: 'tool-result',
            id: call.callId,
            result: reason,
            error: reason
          })
        }
        history.push({ role: 'tool', name: call.name, content: reason })
      }
      openAssistant = null
    }

    function closePendingCards() {
      for (let i = 0; i < qParts.length; i++) {
        if (qParts[i].status === 'pending') qParts[i].status = 'denied'
      }
    }

    function addNotice(turnId, text) {
      const id = `ollama-interrupted-${turnId}`
      if (!byId[id]) {
        const msg = { id, role: 'assistant', parts: [{ type: 'text', text }] }
        byId[id] = msg
        uiMessages.push(msg)
      }
      history.push({ role: 'assistant', content: text })
    }

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]
      if (Number.isInteger(entry.seq) && entry.seq > logSeq) logSeq = entry.seq
      bumpSeq(entry.qId)
      bumpSeq(entry.callId)
      bumpSeq(entry.msgId)
      bumpSeq(entry.turnId)
      if (entry.kind === 'turn-start') {
        finalizeOpenAssistant('Turn ended before this tool returned.')
        openTurnId = entry.turnId
        history.push({ role: 'user', content: entry.text })
        const msg = ensureMessage(entry.userMsgId, 'user')
        msg.parts.push({ type: 'text', text: entry.text })
      } else if (entry.kind === 'assistant') {
        finalizeOpenAssistant('Turn ended before this tool returned.')
        const msg = ensureMessage(entry.msgId, 'assistant')
        const content = typeof entry.content === 'string' ? entry.content : ''
        if (content.trim()) msg.parts.push({ type: 'text', text: content })
        const calls = Array.isArray(entry.calls) ? entry.calls : []
        const openCalls = []
        const toolCalls = []
        for (let j = 0; j < calls.length; j++) {
          const call = calls[j]
          bumpSeq(call.callId)
          const args = call.args && typeof call.args === 'object' ? call.args : {}
          msg.parts.push({ type: 'tool-call', id: call.callId, toolName: call.name, args })
          openCalls.push({ callId: call.callId, name: call.name, answered: false })
          toolCalls.push({ type: 'function', function: { name: call.name, arguments: args } })
        }
        history.push({
          role: 'assistant',
          content,
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {})
        })
        openAssistant = openCalls.length > 0 ? { calls: openCalls, msg } : null
      } else if (entry.kind === 'approval-pending') {
        const msg = byId[entry.msgId]
        if (!msg) continue
        const qPart = {
          type: 'questionnaire',
          id: entry.qId,
          status: 'pending',
          items: [
            {
              name: 'decision',
              prompt: entry.prompt || `Run ${String(entry.name || 'tool').replace(/_/g, ' ')}?`,
              description: entry.description || '',
              choices: [
                { label: 'Approve', value: 'approve' },
                { label: 'Deny', value: 'deny' },
                { label: 'Allow all this turn', value: 'allow-all' }
              ]
            }
          ]
        }
        msg.parts.push(qPart)
        qParts.push(qPart)
      } else if (entry.kind === 'approval-decision') {
        for (let j = qParts.length - 1; j >= 0; j--) {
          if (qParts[j].id === entry.qId) {
            qParts[j].status = entry.status === 'approved' ? 'approved' : 'denied'
            break
          }
        }
      } else if (entry.kind === 'tool') {
        const msg = byId[entry.msgId]
        const result = typeof entry.result === 'string' ? entry.result : ollamaResultText(entry.result)
        if (msg) {
          msg.parts.push({
            type: 'tool-result',
            id: entry.callId,
            result,
            ...(entry.ok === false ? { error: result } : {})
          })
        }
        if (openAssistant) {
          for (let j = 0; j < openAssistant.calls.length; j++) {
            if (openAssistant.calls[j].callId === entry.callId) {
              openAssistant.calls[j].answered = true
              break
            }
          }
        }
        history.push({ role: 'tool', name: entry.name, content: result })
      } else if (entry.kind === 'note') {
        const msg = byId[entry.msgId]
        if (msg) msg.parts.push({ type: 'text', text: entry.text })
      } else if (entry.kind === 'turn-end') {
        finalizeOpenAssistant(
          entry.reason === 'interrupted'
            ? 'Turn interrupted before running.'
            : 'Turn ended before this tool returned.'
        )
        if (entry.reason === 'interrupted') {
          addNotice(entry.turnId, OLLAMA_INTERRUPTED_NOTICE)
        } else if (entry.reason === 'error' && entry.error) {
          const id = `ollama-err-${entry.turnId}`
          if (!byId[id]) {
            const msg = { id, role: 'assistant', parts: [{ type: 'text', text: `Error: ${entry.error}` }] }
            byId[id] = msg
            uiMessages.push(msg)
          }
        }
        closePendingCards()
        openTurnId = null
      }
    }

    let interrupted = false
    logEntries = entries.slice()
    if (openTurnId) {
      finalizeOpenAssistant('Turn interrupted before running.')
      closePendingCards()
      addNotice(openTurnId, OLLAMA_INTERRUPTED_NOTICE)
      pushLogEntry('turn-end', { turnId: openTurnId, reason: 'interrupted' })
      interrupted = true
    }
    msgSeq = maxSeq
    return { messages: uiMessages.slice(), interrupted }
  }

  function outboundHistory() {
    // Trim tool output from completed earlier turns before sending it to the
    // model. Short replies (confirmations, cancellations, errors) stay so the
    // model still knows what just happened; large payloads become a pointer.
    // Stored and displayed messages are never shrunk.
    let lastUser = -1
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].role === 'user') {
        lastUser = i
        break
      }
    }
    const out = []
    for (let i = 0; i < history.length; i++) {
      const msg = history[i]
      if (msg.role === 'tool' && i < lastUser) {
        const content = typeof msg.content === 'string' ? msg.content : ''
        if (content.length > OLLAMA_MAX_OLD_TOOL_CHARS) {
          out.push({
            role: 'tool',
            name: msg.name,
            content: `[Earlier tool output omitted: ${content.length} chars. Re-run the tool if you need it.]`
          })
          continue
        }
      }
      out.push(msg)
    }
    return out
  }

  function finishTurn(turn, reason, extra) {
    if (!turn || turn.finished) return
    turn.finished = true
    const finalReason = turn.explicitCancel ? 'cancelled' : reason
    appendTurnLog(turn, 'turn-end', { turnId: turn.id, reason: finalReason, ...(extra || {}) })
  }

  function newTurn() {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    return {
      id: `ollama-turn-${++msgSeq}`,
      epoch: logEpoch,
      cancelled: false,
      explicitCancel: false,
      controller,
      allowAll: false,
      finished: false
    }
  }

  function cancelTurn(turn) {
    if (!turn || turn.cancelled) return
    turn.cancelled = true
    if (turn.controller) {
      try {
        turn.controller.abort()
      } catch {
        /* ignore abort failures */
      }
    }
  }

  function turnCancelled(turn) {
    return stopped || turn.cancelled || (turn.controller !== null && turn.controller.signal.aborted)
  }

  function waitForDecision(turn, qId) {
    return new Promise((resolve) => {
      pendingApproval = { qId, turn, resolve }
      if (turn.pause) {
        const notify = turn.pause
        turn.pause = null
        notify()
      }
    })
  }

  function settlePending(decision) {
    if (!pendingApproval) return
    const cur = pendingApproval
    pendingApproval = null
    cur.resolve(decision)
  }

  async function requestChat(turn, body) {
    const init = {
      url: `${baseUrl}/api/chat`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 60000
    }
    if (turn.controller) init.signal = turn.controller.signal
    return requestFn(init)
  }

  function parseToolArgs(raw) {
    if (raw && typeof raw === 'object') return raw
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object') return parsed
      } catch {
        /* fall through to empty args */
      }
    }
    return {}
  }

  async function runTurn(turn) {
    if (turnCancelled(turn)) {
      finishTurn(turn, turn.explicitCancel ? 'cancelled' : 'interrupted')
      return
    }
    emit({ type: 'status', status: 'streaming', error: null })

    for (let step = 0; step < OLLAMA_MAX_STEPS; step++) {
      let res = null
      try {
        res = await requestChat(turn, {
          model: activeModel,
          messages: outboundHistory(),
          tools: OLLAMA_TOOLS,
          stream: false
        })
      } catch (error) {
        if (turnCancelled(turn)) {
          finishTurn(turn, turn.explicitCancel ? 'cancelled' : 'interrupted')
          if (!stopped) emit({ type: 'status', status: 'ready', error: null })
          activeTurn = null
          return
        }
        const message = error && error.message ? String(error.message) : String(error)
        finishTurn(turn, 'error', { error: message })
        emit({
          type: 'status',
          status: 'error',
          error: message
        })
        activeTurn = null
        return
      }
      if (stopped) {
        finishTurn(turn, 'interrupted')
        activeTurn = null
        return
      }
      if (turn.cancelled) {
        finishTurn(turn, turn.explicitCancel ? 'cancelled' : 'interrupted')
        if (!stopped) emit({ type: 'status', status: 'ready', error: null })
        activeTurn = null
        return
      }
      if (!res || !res.ok || !res.json || !res.json.message) {
        const message = (res && res.error) || `Ollama request failed (HTTP ${res ? res.status : 0})`
        finishTurn(turn, 'error', { error: message })
        emit({
          type: 'status',
          status: 'error',
          error: message
        })
        activeTurn = null
        return
      }

      const reply = res.json.message
      const content = typeof reply.content === 'string' ? reply.content : ''
      const toolCalls = Array.isArray(reply.tool_calls) ? reply.tool_calls : []
      history.push({
        role: 'assistant',
        content,
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {})
      })

      const msgId = `ollama-a-${++msgSeq}`
      let parts = []
      if (content.trim()) parts.push({ type: 'text', text: content })

      if (toolCalls.length === 0) {
        if (parts.length === 0) parts.push({ type: 'text', text: '(No response)' })
        appendTurnLog(turn, 'assistant', { turnId: turn.id, msgId, content, calls: [] })
        emitUiMessage({ id: msgId, role: 'assistant', parts })
        finishTurn(turn, 'complete')
        emit({ type: 'status', status: 'ready', error: null })
        activeTurn = null
        return
      }

      // Register every call first, then settle them in order. Each call ends
      // with a tool message: Ollama rejects a history whose assistant
      // tool_calls lack matching tool replies.
      const calls = []
      for (let i = 0; i < toolCalls.length; i++) {
        const tc = toolCalls[i]
        const fn = tc && tc.function ? tc.function : {}
        const name = String(fn.name || 'tool')
        const args = parseToolArgs(fn.arguments)
        const callId = `ollama-tc-${++msgSeq}`
        parts = [...parts, { type: 'tool-call', id: callId, toolName: name, args }]
        calls.push({ name, args, callId })
      }
      appendTurnLog(turn, 'assistant', {
        turnId: turn.id,
        msgId,
        content,
        calls: calls.map((call) => ({ callId: call.callId, name: call.name, args: call.args }))
      })
      emitUiMessage({ id: msgId, role: 'assistant', parts: [...parts] })

      let cancelledDuringBatch = false
      for (let i = 0; i < calls.length; i++) {
        const call = calls[i]
        let outcome
        if (turnCancelled(turn)) {
          outcome = { ok: false, result: 'Turn cancelled before running.' }
          cancelledDuringBatch = true
        } else if (READ_ONLY_OLLAMA_TOOLS[call.name]) {
          outcome = executeOllamaTool(call.name, call.args, stageBus)
        } else if (GATED_OLLAMA_TOOLS[call.name]) {
          // Validate and preview with dryRun before asking. Invalid calls fail
          // straight back to the model without spending the user's attention.
          const preview = previewGatedTool(call.name, call.args, stageBus)
          if (!preview.ok) {
            outcome = { ok: false, result: preview.error }
          } else if (turn.allowAll) {
            outcome = executeOllamaTool(call.name, call.args, stageBus, { expectedRevision: preview.revision })
          } else {
            const qId = `ollama-q-${++msgSeq}`
            const qPart = {
              type: 'questionnaire',
              id: qId,
              status: 'pending',
              items: [
                {
                  name: 'decision',
                  prompt: `Run ${call.name.replace(/_/g, ' ')}?`,
                  description: describeToolPreview(call.name, call.args, preview),
                  choices: [
                    { label: 'Approve', value: 'approve' },
                    { label: 'Deny', value: 'deny' },
                    { label: 'Allow all this turn', value: 'allow-all' }
                  ]
                }
              ]
            }
            parts = [...parts, qPart]
            emitUiMessage({ id: msgId, role: 'assistant', parts: [...parts] })
            appendTurnLog(turn, 'approval-pending', {
              turnId: turn.id,
              msgId,
              qId,
              callId: call.callId,
              name: call.name,
              prompt: qPart.items[0].prompt,
              description: qPart.items[0].description
            })
            emit({ type: 'status', status: 'awaiting-input', error: null })
            const decision = await waitForDecision(turn, qId)
            if (stopped) {
              finishTurn(turn, 'interrupted')
              activeTurn = null
              return
            }
            const allowTurn = decision === 'allow-all' && !turnCancelled(turn)
            if (allowTurn) turn.allowAll = true
            const approved = (decision === 'approve' || allowTurn) && !turnCancelled(turn)
            parts = parts.map((p) => (p.id === qId ? { ...p, status: approved ? 'approved' : 'denied' } : p))
            appendTurnLog(turn, 'approval-decision', {
              turnId: turn.id,
              qId,
              status: approved ? 'approved' : 'denied'
            })
            if (approved) {
              outcome = executeOllamaTool(call.name, call.args, stageBus, { expectedRevision: preview.revision })
            } else if (turnCancelled(turn) || decision === 'cancel') {
              outcome = { ok: false, result: 'Turn cancelled before running.' }
              cancelledDuringBatch = true
            } else {
              outcome = {
                ok: false,
                result: `The user declined to run ${call.name}. Do not retry it unless they ask.`
              }
            }
          }
        } else {
          outcome = executeOllamaTool(call.name, call.args, stageBus)
        }

        if (!outcome || typeof outcome !== 'object') {
          outcome = { ok: false, result: 'Tool returned no result' }
        }
        const text = clipResultText(call.name, outcome.result)
        parts = [
          ...parts,
          {
            type: 'tool-result',
            id: call.callId,
            result: text,
            ...(outcome.ok ? {} : { error: text })
          }
        ]
        history.push({ role: 'tool', name: call.name, content: text })
        appendTurnLog(turn, 'tool', {
          turnId: turn.id,
          msgId,
          callId: call.callId,
          name: call.name,
          ok: Boolean(outcome.ok),
          result: text
        })
      }

      emitUiMessage({ id: msgId, role: 'assistant', parts: [...parts] })
      if (cancelledDuringBatch || turnCancelled(turn)) {
        finishTurn(turn, turn.explicitCancel ? 'cancelled' : 'interrupted')
        if (!stopped) emit({ type: 'status', status: 'ready', error: null })
        activeTurn = null
        return
      }
      if (step === OLLAMA_MAX_STEPS - 1) {
        parts = [...parts, { type: 'text', text: OLLAMA_STEP_LIMIT_NOTICE }]
        emitUiMessage({ id: msgId, role: 'assistant', parts: [...parts] })
        appendTurnLog(turn, 'note', { turnId: turn.id, msgId, text: OLLAMA_STEP_LIMIT_NOTICE })
        finishTurn(turn, 'step-limit')
        emit({ type: 'status', status: 'ready', error: null })
        activeTurn = null
        return
      }
      emit({ type: 'status', status: 'streaming', error: null })
    }
    finishTurn(turn, 'complete')
    activeTurn = null
  }

  return {
    get model() { return activeModel },
    async start(fn) {
      emit = fn
      if (!silentProbe) emit({ type: 'status', status: 'connecting', error: null })
      const probe = await requestFn({ url: `${baseUrl}/api/tags`, method: 'GET', timeoutMs: 2000 })
      if (stopped) return
      if (!probe || !probe.ok || !probe.json || !Array.isArray(probe.json.models)) {
        if (silentProbe) {
          emit({ type: 'status', status: 'disconnected', error: null })
        } else {
          emit({ type: 'status', status: 'error', error: `Can\u2019t reach Ollama at ${baseUrl}.` })
        }
        return
      }
      const names = probe.json.models.map((m) => m && m.name).filter(Boolean)
      if (names.length > 0 && names.indexOf(activeModel) === -1) {
        activeModel = names[0]
      }
      const restored = restoreState()
      emit({ type: 'snapshot', messages: restored.messages, status: 'ready', error: null })
    },
    async send(text) {
      if (stopped) return false
      const turn = newTurn()
      const uId = `ollama-u-${++msgSeq}`
      const uMsg = { id: uId, role: 'user', parts: [{ type: 'text', text }] }
      emitUiMessage(uMsg)
      history.push({ role: 'user', content: text })
      appendTurnLog(turn, 'turn-start', { turnId: turn.id, userMsgId: uId, text })
      activeTurn = turn
      const finished = runTurn(turn)
      finished.catch(() => {})
      const paused = new Promise((resolve) => {
        turn.pause = resolve
      })
      await Promise.race([finished, paused])
      return true
    },
    answer(id, answers) {
      if (stopped || !pendingApproval || pendingApproval.qId !== id) return
      const decision = answers && answers.decision
      if (decision === 'approve' || decision === 'allow-all') settlePending(decision)
      else settlePending('deny')
    },
    cancel() {
      const turn = activeTurn
      if (turn) {
        turn.explicitCancel = true
        cancelTurn(turn)
      }
      settlePending('cancel')
      if (!stopped) emit({ type: 'status', status: 'ready', error: null })
    },
    create() {
      const turn = activeTurn
      if (turn) cancelTurn(turn)
      settlePending('cancel')
      activeTurn = null
      logEpoch += 1
      logEntries = []
      logSeq = 0
      uiMessages = []
      history = [{ role: 'system', content: OLLAMA_SYSTEM_PROMPT }]
      try {
        storeRemove(AGENT_LOG_STORAGE_KEY)
      } catch {
        /* ignore storage removal failures */
      }
      emit({ type: 'snapshot', messages: [], status: 'ready', error: null })
    },
    stop() {
      stopped = true
      const turn = activeTurn
      if (turn) cancelTurn(turn)
      settlePending('cancel')
    }
  }
}

let localMsgSeq = 0

export function createAgentSession(opts = {}) {
  const stageBus = opts.stageBus || null
  const fetchFn = opts.fetchFn || null
  const requestFn = opts.requestFn || httpRequest
  const storage = opts.storage
  const platformStorage = {
    getItem: getStorageItem,
    setItem: setStorageItem,
    removeItem: removeStorageItem
  }
  const durableStorage = storage || platformStorage
  const autoConnect = opts.autoConnect !== false
  const readEventsImpl = opts.readEventsImpl || readEvents

  let status = $state('disconnected')
  let provider = $state('ollama')
  let model = $state(DEFAULT_OLLAMA_MODEL)
  let url = $state(DEFAULT_OLLAMA_URL)
  let messages = $state([])
  let chats = $state([])
  let activeId = $state('')
  let error = $state(null)

  let transport = null
  let pending = []
  let timer = null

  function clearPending() {
    if (timer !== null) clearTimeout(timer)
    timer = null
    pending = []
  }

  function flush() {
    if (timer !== null) clearTimeout(timer)
    timer = null
    if (pending.length === 0) return
    const joined = {}
    const order = []
    for (let i = 0; i < pending.length; i++) {
      const d = pending[i]
      const key = `${d.messageId} ${d.part}`
      if (joined[key]) {
        joined[key].text += d.text
      } else {
        joined[key] = { ...d }
        order.push(key)
      }
    }
    pending = []
    for (let i = 0; i < order.length; i++) {
      const d = joined[order[i]]
      let message = null
      for (let j = 0; j < messages.length; j++) {
        if (messages[j].id === d.messageId) {
          message = messages[j]
          break
        }
      }
      if (!message) continue
      const tail = lastItem(message.parts)
      if (tail && tail.type === d.part) tail.text += d.text
      else message.parts = [...message.parts, { type: d.part, text: d.text }]
    }
  }

  function receive(event) {
    if (event.type === 'delta') {
      pending.push(event)
      if (timer === null) timer = setTimeout(flush, FLUSH_MS)
      return
    }
    flush()
    if (event.type === 'chats') {
      chats = event.chats || []
      if (event.activeId != null) activeId = event.activeId
    } else if (event.type === 'snapshot') {
      messages = event.messages || []
      status = event.status || 'ready'
      error = event.error || null
    } else if (event.type === 'message' && event.message) {
      let found = -1
      for (let i = 0; i < messages.length; i++) {
        if (messages[i].id === event.message.id) {
          found = i
          break
        }
      }
      if (found < 0) messages = [...messages, event.message]
      else messages[found].parts = event.message.parts
    } else if (event.type === 'status') {
      status = event.status || status
      error = event.error || null
    }
  }

  function appendLocalPair(userText, replyText, ok = true) {
    const uId = `local-u-${++localMsgSeq}`
    const aId = `local-a-${++localMsgSeq}`
    messages = [
      ...messages,
      { id: uId, role: 'user', parts: [{ type: 'text', text: userText }] },
      {
        id: aId,
        role: 'assistant',
        parts: [{ type: 'text', text: ok ? replyText : `Error: ${replyText}` }]
      }
    ]
  }

  function connect(cfg = {}) {
    const mode = cfg.provider === 'server' || cfg.code || cfg.token ? 'server' : (cfg.provider || 'ollama')
    const defaultUrl = mode === 'ollama' ? DEFAULT_OLLAMA_URL : DEFAULT_AGENT_URL
    const nextUrl = normalizeAgentUrl(cfg.url || defaultUrl)
    if (!nextUrl) {
      status = 'error'
      error = 'Enter a valid http:// or https:// URL.'
      return false
    }
    disconnect()
    provider = mode
    url = nextUrl
    if (typeof cfg.model === 'string' && cfg.model.trim()) model = cfg.model.trim()
    if (mode === 'server') saveAgentUrl(nextUrl, storage)
    error = null
    status = cfg.silentProbe ? 'disconnected' : 'connecting'
    if (mode === 'ollama') {
      transport = createOllamaTransport({
        url: nextUrl,
        model,
        stageBus,
        storage: durableStorage,
        requestFn,
        silentProbe: Boolean(cfg.silentProbe)
      })
    } else {
      transport = createAgentTransport({
        url: nextUrl,
        code: typeof cfg.code === 'string' ? cfg.code.trim() : '',
        token: typeof cfg.token === 'string' ? cfg.token.trim() : '',
        fetchFn,
        readEventsImpl
      })
    }
    void transport.start((ev) => {
      if (mode === 'ollama' && transport && transport.model) model = transport.model
      receive(ev)
    })
    return true
  }

  function disconnect() {
    clearPending()
    if (transport) {
      transport.stop()
      transport = null
    }
    status = 'disconnected'
    error = null
    activeId = ''
  }

  function send(rawText) {
    const text = String(rawText ?? '').trim()
    if (!text) return false
    if (text.charAt(0) === '/') {
      const res = runLocalSlashCommand(text, stageBus)
      if (res.handled) {
        appendLocalPair(text, res.summary || 'Done.', res.ok !== false)
        return true
      }
    }
    if (!transport || status === 'disconnected') {
      const hint = 'Not connected to turtle-agent. Click Connect or try /desk coding, /status, /undo, /help.'
      appendLocalPair(text, hint, true)
      return true
    }
    const waiting = status === 'ready' || status === 'error'
    if (!waiting) return false
    void transport.send(text)
    return true
  }

  function answer(id, answers) {
    if (transport) transport.answer(id, answers)
  }

  function cancel() {
    if (transport && (status === 'streaming' || status === 'awaiting-input')) {
      transport.cancel()
    }
  }

  function newChat() {
    clearPending()
    if (transport) {
      transport.create()
    } else {
      messages = []
      error = null
    }
  }

  function dispose() {
    disconnect()
  }

  const search =
    typeof globalThis !== 'undefined' && globalThis.location && typeof globalThis.location.search === 'string'
      ? globalThis.location.search
      : ''
  const globalConfig = typeof globalThis !== 'undefined' ? globalThis.__TURTLE_AGENT__ : null
  const initialCfg = resolveAgentConfig({ search, globalConfig, storage })
  if (initialCfg) {
    url = initialCfg.url
    if (autoConnect && initialCfg.autoStart) {
      connect({ ...initialCfg, provider: 'server' })
    } else if (autoConnect) {
      connect({ provider: 'ollama', url: DEFAULT_OLLAMA_URL, model: DEFAULT_OLLAMA_MODEL, silentProbe: true })
    }
  } else if (autoConnect) {
    connect({ provider: 'ollama', url: DEFAULT_OLLAMA_URL, model: DEFAULT_OLLAMA_MODEL, silentProbe: true })
  }

  return {
    get status() { return status },
    get provider() { return provider },
    get model() { return model },
    get url() { return url },
    get messages() { return messages },
    get chats() { return chats },
    get activeId() { return activeId },
    get error() { return error },
    get busy() { return status === 'streaming' || status === 'awaiting-input' },
    get connected() { return transport !== null && status !== 'disconnected' },
    get pendingQuestion() {
      if (status !== 'awaiting-input') return null
      for (let i = messages.length - 1; i >= 0; i--) {
        const parts = messages[i].parts || []
        for (let j = 0; j < parts.length; j++) {
          const part = parts[j]
          if (part && part.type === 'questionnaire' && part.status === 'pending') return part
        }
      }
      return null
    },
    connect,
    disconnect,
    send,
    answer,
    cancel,
    newChat,
    dispose
  }
}
