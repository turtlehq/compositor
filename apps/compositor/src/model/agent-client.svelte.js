// In-shell turtle-agent client for Horizon Compositor (Qt + Web parity).
// Supports live HTTP + SSE streaming against a running turtle-agent server
// as well as offline local slash commands directly on StageCommands.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import {
  getLaunchArgs,
  getStorageItem,
  removeStorageItem,
  setStorageItem
} from '#platform'
import { readEvents } from '@turtle/svelte-qml/net/events.js'

export const AGENT_STORAGE_KEY = 'horizon-agent-config:v1'
export const DEFAULT_AGENT_URL = 'http://127.0.0.1:4318'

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

let localMsgSeq = 0

export function createAgentSession(opts = {}) {
  const stageBus = opts.stageBus || null
  const fetchFn = opts.fetchFn || null
  const storage = opts.storage
  const autoConnect = opts.autoConnect !== false
  const readEventsImpl = opts.readEventsImpl || readEvents

  let status = $state('disconnected')
  let url = $state(DEFAULT_AGENT_URL)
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
    const nextUrl = normalizeAgentUrl(cfg.url || url)
    if (!nextUrl) {
      status = 'error'
      error = 'Enter a valid http:// or https:// URL.'
      return false
    }
    disconnect()
    url = nextUrl
    saveAgentUrl(nextUrl, storage)
    error = null
    status = 'connecting'
    transport = createAgentTransport({
      url: nextUrl,
      code: typeof cfg.code === 'string' ? cfg.code.trim() : '',
      token: typeof cfg.token === 'string' ? cfg.token.trim() : '',
      fetchFn,
      readEventsImpl
    })
    void transport.start((ev) => receive(ev))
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
      connect(initialCfg)
    }
  }

  return {
    get status() { return status },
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
