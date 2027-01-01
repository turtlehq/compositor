// Structured data-plane Problems store for Horizon Compositor.
// Tracks validation, formula, shortcut, stage, and Trellis sync diagnostics
// with deterministic keys so repeated failures update in place.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

function cloneJson(v) {
  return JSON.parse(JSON.stringify(v))
}

export function createProblemsStore(opts = {}) {
  const maxEntries = Number.isInteger(opts.maxEntries) && opts.maxEntries > 0 ? opts.maxEntries : 100
  const listeners = new Set()
  let seq = 0
  let items = []

  function notify() {
    const snap = list()
    listeners.forEach((fn) => {
      try {
        fn(snap)
      } catch {
        /* isolate listener errors */
      }
    })
  }

  function makeKey(entry) {
    if (entry.key && typeof entry.key === 'string') return entry.key
    return `${entry.source ?? 'unknown'}:${entry.entityId ?? ''}:${entry.path ?? ''}`
  }

  function report(raw = {}) {
    const source = typeof raw.source === 'string' && raw.source ? raw.source : 'stage'
    const severity = raw.severity === 'warning' ? 'warning' : 'error'
    const code = typeof raw.code === 'string' && raw.code ? raw.code : 'validationFailed'
    const entityId = raw.entityId !== undefined && raw.entityId !== null ? String(raw.entityId) : null
    const path = raw.path !== undefined && raw.path !== null ? String(raw.path) : null
    const message = typeof raw.message === 'string' && raw.message ? raw.message : 'Validation failed'
    const fixHint = typeof raw.fixHint === 'string' && raw.fixHint ? raw.fixHint : null
    const key = makeKey({ key: raw.key, source, entityId, path })
    const existingIdx = items.findIndex((item) => item.key === key)
    const id = existingIdx !== -1 ? items[existingIdx].id : `prob_${++seq}`
    const entry = {
      id,
      key,
      source,
      severity,
      code,
      entityId,
      path,
      message,
      fixHint,
      at: Date.now()
    }
    if (existingIdx !== -1) {
      items.splice(existingIdx, 1)
    }
    items.unshift(entry)
    if (items.length > maxEntries) {
      items.length = maxEntries
    }
    notify()
    return cloneJson(entry)
  }

  function clear(idOrKey) {
    if (!idOrKey) return false
    const idx = items.findIndex((item) => item.id === idOrKey || item.key === idOrKey)
    if (idx === -1) return false
    items.splice(idx, 1)
    notify()
    return true
  }

  function clearSource(source, entityId = null) {
    const before = items.length
    items = items.filter((item) => {
      if (item.source !== source) return true
      if (entityId !== null && item.entityId !== entityId) return true
      return false
    })
    if (items.length !== before) {
      notify()
      return before - items.length
    }
    return 0
  }

  function clearAll() {
    if (items.length === 0) return 0
    const count = items.length
    items = []
    notify()
    return count
  }

  function list() {
    return cloneJson(items)
  }

  function count() {
    return items.length
  }

  function formatFixPrompt() {
    if (items.length === 0) return 'No active Horizon data-plane problems.'
    const lines = [
      'Fix the following Horizon Compositor data-plane problems (update Trellis entities, settings/formula sheets, or call runStageCommand — do not patch Stage.svelte):',
      ''
    ]
    for (let i = 0; i < items.length; i++) {
      const p = items[i]
      const loc = [p.entityId, p.path].filter(Boolean).join(' · ') || p.source
      lines.push(`${i + 1}. [${p.severity.toUpperCase()}] (${p.source}/${p.code}) ${loc}: ${p.message}`)
      if (p.fixHint) lines.push(`   Fix hint: ${p.fixHint}`)
    }
    return lines.join('\n')
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {}
    listeners.add(fn)
    return () => listeners.delete(fn)
  }

  return {
    report,
    clear,
    clearSource,
    clearAll,
    list,
    count,
    formatFixPrompt,
    subscribe
  }
}
