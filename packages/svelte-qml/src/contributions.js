// Renderer-agnostic declarative contribution registries (ADR-0019).
// Domain modules declare menu items and settings schemas as data; the host shell
// composes, renders, persists, and validates them in one place.
//
// QV4-safe: avoid .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(),
// .toSpliced(), and structuredClone().

const VALID_FIELD_TYPES = ['boolean', 'select', 'number', 'string', 'object', 'action']

function cloneDefault(value) {
  if (Array.isArray(value)) return value.slice()
  if (value && typeof value === 'object') return { ...value }
  return value
}

function normalizeStringList(single, many) {
  const raw = Array.isArray(many) ? many : many !== undefined ? [many] : single !== undefined ? [single] : []
  const out = []
  for (let i = 0; i < raw.length; i++) {
    const s = raw[i]
    if (typeof s === 'string' && s.length > 0 && out.indexOf(s) === -1) out.push(s)
  }
  return out
}

function notify(listeners) {
  listeners.forEach((fn) => {
    try {
      fn()
    } catch {
      /* isolate subscriber errors */
    }
  })
}

function cleanSeparators(items) {
  const out = []
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (!it) continue
    if (it.separator) {
      if (out.length === 0 || out[out.length - 1].separator) continue
      out.push(it)
    } else {
      out.push(it)
    }
  }
  while (out.length > 0 && out[out.length - 1].separator) out.pop()
  return out
}

export function createMenuRegistry() {
  let entries = []
  let seq = 0
  const listeners = new Set()

  function unregister(id) {
    const before = entries.length
    entries = entries.filter((e) => e.id !== id)
    if (entries.length !== before) {
      notify(listeners)
      return true
    }
    return false
  }

  function register(contributor, opts = {}) {
    if (!contributor || typeof contributor.id !== 'string' || !contributor.id) {
      throw new Error('Menu contributor requires a non-empty string id')
    }
    const regions = normalizeStringList(contributor.region, contributor.regions)
    if (regions.length === 0) {
      throw new Error(`Menu contributor "${contributor.id}" requires at least one region`)
    }
    const existingIdx = entries.findIndex((e) => e.id === contributor.id)
    if (existingIdx !== -1 && !opts.replace) {
      throw new Error(`Menu contributor "${contributor.id}" is already registered`)
    }
    let entrySeq = ++seq
    if (existingIdx !== -1) {
      entrySeq = entries[existingIdx].seq
      entries.splice(existingIdx, 1)
    }
    const entry = {
      id: contributor.id,
      regions,
      group: contributor.group || contributor.id,
      priority: Number.isFinite(contributor.priority) ? contributor.priority : 0,
      title: contributor.title,
      when: contributor.when,
      items: contributor.items,
      seq: entrySeq
    }
    entries.push(entry)
    notify(listeners)
    let disposed = false
    return function dispose() {
      if (disposed) return false
      disposed = true
      return unregister(entry.id)
    }
  }

  function resolve(regionOrChain, ctx = {}, opts = {}) {
    const chain = Array.isArray(regionOrChain) ? regionOrChain : [regionOrChain]
    let title = opts.title !== undefined ? opts.title : ''
    const raw = []
    let lastBucket = null
    let sepIdx = 0

    for (let r = 0; r < chain.length; r++) {
      const region = chain[r]
      if (!region) continue
      const matching = entries
        .filter((e) => e.regions.indexOf(region) !== -1 || e.regions.indexOf('*') !== -1)
        .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.seq - b.seq))

      for (let i = 0; i < matching.length; i++) {
        const entry = matching[i]
        if (entry.when && !entry.when(ctx)) continue
        if (!title && entry.title !== undefined) {
          const t = typeof entry.title === 'function' ? entry.title(ctx) : entry.title
          if (typeof t === 'string' && t.length > 0) title = t
        }
        const evaluated = typeof entry.items === 'function' ? entry.items(ctx) : entry.items
        if (!Array.isArray(evaluated) || evaluated.length === 0) continue
        const filtered = evaluated.filter(Boolean)
        if (filtered.length === 0) continue

        const bucket = `${region}::${entry.group}`
        if (lastBucket !== null && bucket !== lastBucket) {
          raw.push({ separator: true, id: `sep-${sepIdx++}` })
        }
        for (let k = 0; k < filtered.length; k++) raw.push(filtered[k])
        lastBucket = bucket
      }
    }

    return { title: title || '', items: cleanSeparators(raw) }
  }

  function list(region) {
    const src = region ? entries.filter((e) => e.regions.indexOf(region) !== -1) : entries
    return src.map((e) => ({ id: e.id, regions: e.regions.slice(), group: e.group, priority: e.priority }))
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {}
    listeners.add(fn)
    return () => listeners.delete(fn)
  }

  function clear() {
    if (entries.length === 0) return
    entries = []
    notify(listeners)
  }

  return { register, unregister, resolve, list, subscribe, clear }
}

function optionValuesOf(options) {
  const out = []
  for (let i = 0; i < options.length; i++) {
    const opt = options[i]
    out.push(opt && typeof opt === 'object' && 'value' in opt ? opt.value : opt)
  }
  return out
}

export function createSettingsRegistry() {
  let contributors = []
  let seq = 0
  const listeners = new Set()

  function allSectionsFrom(list) {
    const out = []
    for (let i = 0; i < list.length; i++) {
      const c = list[i]
      for (let j = 0; j < c.sections.length; j++) out.push(c.sections[j])
    }
    return out
  }

  function allFieldsFrom(list) {
    const out = []
    for (let i = 0; i < list.length; i++) {
      const c = list[i]
      for (let j = 0; j < c.fields.length; j++) out.push(c.fields[j])
    }
    return out
  }

  function unregister(id) {
    const before = contributors.length
    contributors = contributors.filter((c) => c.id !== id)
    if (contributors.length !== before) {
      notify(listeners)
      return true
    }
    return false
  }

  function register(contributor, opts = {}) {
    if (!contributor || typeof contributor.id !== 'string' || !contributor.id) {
      throw new Error('Settings contributor requires a non-empty string id')
    }
    const existingIdx = contributors.findIndex((c) => c.id === contributor.id)
    if (existingIdx !== -1 && !opts.replace) {
      throw new Error(`Settings contributor "${contributor.id}" is already registered`)
    }

    const others = existingIdx !== -1 ? contributors.filter((_, i) => i !== existingIdx) : contributors
    const rawSections = Array.isArray(contributor.sections)
      ? contributor.sections
      : contributor.section
        ? [contributor.section]
        : []
    const rawFields = Array.isArray(contributor.fields)
      ? contributor.fields
      : Array.isArray(contributor.schema)
        ? contributor.schema
        : []

    const otherSectionIds = new Set(allSectionsFrom(others).map((s) => s.id))
    const seenSectionIds = new Set()
    const sections = rawSections.map((s) => {
      if (!s || typeof s.id !== 'string' || !s.id) {
        throw new Error(`Settings contributor "${contributor.id}" has a section without a valid id`)
      }
      if (otherSectionIds.has(s.id) || seenSectionIds.has(s.id)) {
        throw new Error(`Duplicate settings section id "${s.id}"`)
      }
      seenSectionIds.add(s.id)
      return { ...s, order: Number.isFinite(s.order) ? s.order : 0, _seq: ++seq }
    })

    const defaultSectionId = sections.length === 1 ? sections[0].id : undefined
    const otherFieldKeys = new Set(allFieldsFrom(others).map((f) => f.key))
    const seenFieldKeys = new Set()
    const fields = rawFields.map((f) => {
      if (!f || typeof f.key !== 'string' || !f.key) {
        throw new Error(`Settings contributor "${contributor.id}" has a field without a valid key`)
      }
      if (VALID_FIELD_TYPES.indexOf(f.type) === -1) {
        throw new Error(`Settings field "${f.key}" has invalid type "${f.type}"`)
      }
      if (f.type === 'select' && (!Array.isArray(f.options) || f.options.length === 0)) {
        throw new Error(`Select settings field "${f.key}" requires a non-empty options array`)
      }
      if (otherFieldKeys.has(f.key) || seenFieldKeys.has(f.key)) {
        throw new Error(`Duplicate settings field key "${f.key}"`)
      }
      seenFieldKeys.add(f.key)
      return f.section === undefined && defaultSectionId ? { ...f, section: defaultSectionId } : { ...f }
    })

    const entry = { id: contributor.id, sections, fields, seq: ++seq }
    if (existingIdx !== -1) contributors.splice(existingIdx, 1, entry)
    else contributors.push(entry)
    notify(listeners)

    let disposed = false
    return function dispose() {
      if (disposed) return false
      disposed = true
      return unregister(entry.id)
    }
  }

  function getSections() {
    return allSectionsFrom(contributors)
      .sort((a, b) => (a.order !== b.order ? a.order - b.order : a._seq - b._seq))
      .map((s) => {
        const { _seq, ...rest } = s
        return rest
      })
  }

  function getSectionGroups() {
    const sections = getSections()
    const groups = []
    for (let i = 0; i < sections.length; i++) {
      const g = sections[i].group
      if (g && groups.indexOf(g) === -1) groups.push(g)
    }
    return groups
  }

  function getSchema(opts = {}) {
    const fields = allFieldsFrom(contributors)
    return fields.filter((f) => {
      if (opts.section && f.section !== opts.section) return false
      if (opts.platform && Array.isArray(f.platformOnly) && f.platformOnly.indexOf(opts.platform) === -1) {
        return false
      }
      return true
    })
  }

  function getFieldsForSection(sectionId, opts = {}) {
    return getSchema({ ...opts, section: sectionId })
  }

  function getDefaults() {
    const out = {}
    const fields = allFieldsFrom(contributors)
    for (let i = 0; i < fields.length; i++) {
      out[fields[i].key] = cloneDefault(fields[i].default)
    }
    return out
  }

  function schemaKeySet() {
    return new Set(allFieldsFrom(contributors).map((f) => f.key))
  }

  function findField(key) {
    const fields = allFieldsFrom(contributors)
    for (let i = 0; i < fields.length; i++) {
      if (fields[i].key === key) return fields[i]
    }
    return null
  }

  function validateValue(key, value) {
    const field = findField(key)
    if (!field) return { ok: false, error: `Unknown settings key "${key}"` }
    if (field.type === 'boolean') {
      return typeof value === 'boolean'
        ? { ok: true, value }
        : { ok: false, error: `"${key}" must be a boolean` }
    }
    if (field.type === 'string') {
      return typeof value === 'string'
        ? { ok: true, value }
        : { ok: false, error: `"${key}" must be a string` }
    }
    if (field.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return { ok: false, error: `"${key}" must be a finite number` }
      }
      if (field.min !== undefined && value < field.min) {
        return { ok: false, error: `"${key}" must be >= ${field.min}` }
      }
      if (field.max !== undefined && value > field.max) {
        return { ok: false, error: `"${key}" must be <= ${field.max}` }
      }
      return { ok: true, value }
    }
    if (field.type === 'select') {
      const allowed = optionValuesOf(field.options)
      return allowed.indexOf(value) !== -1
        ? { ok: true, value }
        : { ok: false, error: `"${key}" must be one of: ${allowed.join(', ')}` }
    }
    if (field.type === 'object') {
      return value && typeof value === 'object' && !Array.isArray(value)
        ? { ok: true, value }
        : { ok: false, error: `"${key}" must be an object` }
    }
    return { ok: true, value: null }
  }

  function validatePatch(patch, opts = {}) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      return { ok: false, errors: ['Patch must be a plain object'] }
    }
    const values = {}
    const errors = []
    const keys = Object.keys(patch)
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i]
      if (opts.ignoreUnknown && !findField(key)) continue
      const res = validateValue(key, patch[key])
      if (res.ok) values[key] = res.value
      else errors.push(res.error)
    }
    return errors.length === 0 ? { ok: true, values } : { ok: false, errors }
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {}
    listeners.add(fn)
    return () => listeners.delete(fn)
  }

  function clear() {
    if (contributors.length === 0) return
    contributors = []
    notify(listeners)
  }

  return {
    register,
    unregister,
    getSections,
    getSectionGroups,
    getSchema,
    getFieldsForSection,
    getDefaults,
    schemaKeySet,
    validateValue,
    validatePatch,
    subscribe,
    clear
  }
}
