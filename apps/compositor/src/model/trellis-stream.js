// Real-time stream transports (SSE via @turtle/svelte-qml/net/events.js and optional WebSocket)
// plus exponential backoff reconnect manager for Horizon TrellisDB Hub sync.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { readEvents } from '@turtle/svelte-qml/net/events.js'

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function parseJsonSafe(text) {
  if (typeof text !== 'string' || !text.trim()) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function toWebSocketUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim().replace(/\/+$/, '')
  if (/^wss?:\/\//i.test(trimmed)) return trimmed
  if (/^https:\/\//i.test(trimmed)) return `wss://${trimmed.slice(8)}/rt`
  if (/^http:\/\//i.test(trimmed)) return `ws://${trimmed.slice(7)}/rt`
  return null
}

/**
 * Streaming SSE transport backed by fetch + readEvents (works on Qt QML and Web).
 */
export function createSseStreamTransport(opts = {}) {
  const url = String(opts.url ?? '')
  const headers = isPlainObject(opts.headers) ? opts.headers : {}
  const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : typeof fetch === 'function' ? fetch : null
  const readEventsImpl = typeof opts.readEventsImpl === 'function' ? opts.readEventsImpl : readEvents

  return {
    start({ onOpen, onEvent, onClose, onUnsupported }) {
      if (!url || !fetchImpl) {
        onUnsupported?.('SSE transport unavailable')
        return { stop() {} }
      }
      let stopped = false
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const stop = () => {
        if (stopped) return
        stopped = true
        try {
          controller?.abort()
        } catch {
          /* ignore */
        }
      }

      ;(async () => {
        try {
          const reqHeaders = { ...headers, accept: 'text/event-stream' }
          const res = await fetchImpl(url, {
            method: 'GET',
            headers: reqHeaders,
            signal: controller ? controller.signal : undefined
          })
          if (stopped) return
          if (res.status === 404 || res.status === 405 || res.status === 501) {
            onUnsupported?.(`Stream endpoint not supported (${res.status})`)
            return
          }
          if (!res.ok) {
            onClose?.(`SSE stream HTTP ${res.status}`)
            return
          }
          onOpen?.()
          await readEventsImpl(res, (ev) => {
            if (stopped) return
            const parsed = parseJsonSafe(ev && ev.data)
            onEvent?.({
              type: (ev && ev.type) || 'message',
              id: (ev && ev.id) || '',
              data: parsed !== null ? parsed : ev && ev.data
            })
          })
          if (!stopped) onClose?.('SSE stream ended')
        } catch (err) {
          if (stopped) return
          const msg = err instanceof Error ? err.message : String(err)
          onClose?.(msg)
        }
      })()

      return { stop }
    }
  }
}

/**
 * WebSocket relay transport (browser/Node; gracefully reports unsupported on Qt QML).
 */
export function createWebSocketStreamTransport(opts = {}) {
  const wsUrl = toWebSocketUrl(opts.url)
  const room = opts.room || 'graph:live'
  const peerId = opts.peerId || 'horizon'
  const WebSocketImpl =
    typeof opts.WebSocketImpl === 'function'
      ? opts.WebSocketImpl
      : typeof WebSocket === 'function'
        ? WebSocket
        : null

  return {
    start({ onOpen, onEvent, onClose, onUnsupported }) {
      if (!wsUrl || !WebSocketImpl) {
        onUnsupported?.('WebSocket transport unavailable')
        return { stop() {} }
      }
      let stopped = false
      let ws = null
      const stop = () => {
        if (stopped) return
        stopped = true
        try {
          ws?.close?.()
        } catch {
          /* ignore */
        }
      }
      try {
        ws = new WebSocketImpl(wsUrl)
      } catch (err) {
        onClose?.(err instanceof Error ? err.message : String(err))
        return { stop }
      }
      const handleOpen = () => {
        if (stopped) return
        onOpen?.()
        try {
          ws.send?.(JSON.stringify({ type: 'join', room, peerId }))
        } catch {
          /* ignore */
        }
      }
      const handleMessage = (ev) => {
        if (stopped) return
        const raw = ev && ev.data !== undefined ? ev.data : ev
        const parsed = typeof raw === 'string' ? parseJsonSafe(raw) : raw
        onEvent?.({
          type: (parsed && parsed.type) || 'message',
          data: parsed !== null ? parsed : raw
        })
      }
      const handleClose = () => {
        if (!stopped) onClose?.('WebSocket closed')
      }
      const handleError = () => {
        if (!stopped) onClose?.('WebSocket error')
      }

      if (typeof ws.addEventListener === 'function') {
        ws.addEventListener('open', handleOpen)
        ws.addEventListener('message', handleMessage)
        ws.addEventListener('close', handleClose)
        ws.addEventListener('error', handleError)
      } else {
        ws.onopen = handleOpen
        ws.onmessage = handleMessage
        ws.onclose = handleClose
        ws.onerror = handleError
      }
      return { stop }
    }
  }
}

/**
 * Reconnecting stream lifecycle manager with exponential backoff and polling fallback.
 */
export function createTrellisStreamManager(opts = {}) {
  const mode = opts.mode === 'ws' ? 'ws' : 'sse'
  const initialBackoffMs = Number.isFinite(opts.initialBackoffMs) && opts.initialBackoffMs > 0 ? opts.initialBackoffMs : 1000
  const maxBackoffMs = Number.isFinite(opts.maxBackoffMs) && opts.maxBackoffMs >= initialBackoffMs ? opts.maxBackoffMs : 30000
  const setTimeoutFn = opts.setTimeoutFn ?? globalThis.setTimeout
  const clearTimeoutFn = opts.clearTimeoutFn ?? globalThis.clearTimeout

  let running = false
  let transport = 'offline'
  let attempt = 0
  let nextRetryAt = null
  let activeHandle = null
  let retryTimer = null

  function setState(nextTransport, nextAttempt = attempt, retryAt = null) {
    transport = nextTransport
    attempt = nextAttempt
    nextRetryAt = retryAt
    opts.onStateChange?.({ transport, attempt, nextRetryAt })
  }

  function clearRetry() {
    if (retryTimer !== null) {
      clearTimeoutFn(retryTimer)
      retryTimer = null
    }
  }

  function createTransport() {
    if (typeof opts.transportFactory === 'function') {
      return opts.transportFactory({
        mode,
        url: opts.url,
        headers: opts.headers,
        peerId: opts.peerId
      })
    }
    if (mode === 'ws') {
      return createWebSocketStreamTransport({
        url: opts.url,
        room: opts.room,
        peerId: opts.peerId,
        WebSocketImpl: opts.WebSocketImpl
      })
    }
    return createSseStreamTransport({
      url: opts.url,
      headers: opts.headers,
      fetchImpl: opts.fetchImpl,
      readEventsImpl: opts.readEventsImpl
    })
  }

  function connectOnce() {
    if (!running) return
    clearRetry()
    setState(attempt > 0 ? 'reconnecting' : 'connecting', attempt, null)
    const impl = createTransport()
    let ended = false

    activeHandle = impl.start({
      onOpen: () => {
        if (!running || ended) return
        setState('stream', 0, null)
      },
      onEvent: (ev) => {
        if (!running || ended) return
        opts.onEvent?.(ev)
      },
      onUnsupported: (reason) => {
        if (!running || ended) return
        ended = true
        activeHandle = null
        clearRetry()
        setState('polling', 0, null)
        opts.onUnsupported?.(reason)
      },
      onClose: (reason) => {
        if (!running || ended) return
        ended = true
        activeHandle = null
        const delay = Math.min(maxBackoffMs, initialBackoffMs * Math.pow(2, attempt))
        const nextAttempt = attempt + 1
        const retryAt = Date.now() + delay
        setState('reconnecting', nextAttempt, retryAt)
        opts.onDisconnect?.(reason, delay, nextAttempt)
        retryTimer = setTimeoutFn(() => {
          retryTimer = null
          connectOnce()
        }, delay)
      }
    })
  }

  function start() {
    if (running) return
    running = true
    attempt = 0
    connectOnce()
  }

  function stop() {
    running = false
    clearRetry()
    if (activeHandle) {
      try {
        activeHandle.stop()
      } catch {
        /* ignore */
      }
      activeHandle = null
    }
    setState('offline', 0, null)
  }

  function getState() {
    return { transport, attempt, nextRetryAt }
  }

  return { start, stop, getState }
}
