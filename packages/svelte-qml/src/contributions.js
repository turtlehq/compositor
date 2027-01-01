// Renderer-agnostic declarative contribution registries (ADR-0019).
// Domain modules declare menu items and settings schemas as data; the host shell
// composes, renders, persists, and validates them in one place.
//
// QV4-safe: avoid .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(),
// .toSpliced(), and structuredClone().

const VALID_FIELD_TYPES = ['boolean', 'select', 'number', 'string', 'object', 'action']
const VALID_FIELD_SCOPES = ['component', 'global', 'workspace', 'pane', 'tab', 'lens']
const VALID_MENU_MODES = ['toggle', 'switch', 'radio', 'segmented', 'cycle']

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
      if (f.scope !== undefined && VALID_FIELD_SCOPES.indexOf(f.scope) === -1) {
        throw new Error(`Settings field "${f.key}" has invalid scope "${f.scope}"`)
      }
      if (f.menuMode !== undefined && VALID_MENU_MODES.indexOf(f.menuMode) === -1) {
        throw new Error(`Settings field "${f.key}" has invalid menuMode "${f.menuMode}"`)
      }
      seenFieldKeys.add(f.key)
      const surfaces = normalizeStringList(f.surface, f.surfaces)
      const normalized = f.section === undefined && defaultSectionId ? { ...f, section: defaultSectionId } : { ...f }
      normalized.scope = f.scope !== undefined ? f.scope : 'component'
      normalized.surfaces = surfaces
      if ('surface' in normalized) delete normalized.surface
      return normalized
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
      if (opts.scope && f.scope !== opts.scope) return false
      if (opts.surface && (!Array.isArray(f.surfaces) || f.surfaces.indexOf(opts.surface) === -1)) return false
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

function normalizeSelectOption(opt) {
  if (opt && typeof opt === 'object' && 'value' in opt) {
    return { value: opt.value, label: opt.label !== undefined ? String(opt.label) : String(opt.value) }
  }
  return { value: opt, label: String(opt) }
}

export function projectSettingsToMenuItems(fields, ctx = {}) {
  if (!Array.isArray(fields) || fields.length === 0) return []
  const indexed = fields.map((field, index) => ({ field, index }))
  indexed.sort((a, b) => {
    const ao = Number.isFinite(a.field.menuOrder) ? a.field.menuOrder : 0
    const bo = Number.isFinite(b.field.menuOrder) ? b.field.menuOrder : 0
    return ao !== bo ? ao - bo : a.index - b.index
  })
  const items = []
  for (let i = 0; i < indexed.length; i++) {
    const field = indexed[i].field
    const cur = typeof ctx.getSetting === 'function' ? ctx.getSetting(field.key) : field.default
    const baseId = field.menuId || `ctx-setting-${field.key}`
    const baseLabel = field.menuLabel || field.label || field.key
    if (field.type === 'boolean') {
      items.push({
        id: baseId,
        kind: 'switch',
        label: baseLabel,
        checked: Boolean(cur),
        keepOpen: true,
        onChange: (next) => ctx.setSetting?.(field.key, Boolean(next)),
        onSelect: () => ctx.setSetting?.(field.key, !cur)
      })
    } else if (field.type === 'select' && Array.isArray(field.options) && field.options.length > 0) {
      const opts = field.options.map(normalizeSelectOption)
      const mode = field.menuMode || 'radio'
      if (mode === 'segmented') {
        items.push({
          id: baseId,
          kind: 'segmented',
          label: baseLabel,
          value: cur,
          options: opts,
          keepOpen: true,
          onChange: (val) => ctx.setSetting?.(field.key, val)
        })
      } else if (mode === 'cycle') {
        let idx = opts.findIndex((opt) => opt.value === cur)
        if (idx === -1) idx = 0
        const nextOpt = opts[(idx + 1) % opts.length]
        items.push({
          id: baseId,
          label: `${baseLabel}: ${opts[idx].label}`,
          icon: field.menuIcon || 'sliders',
          onSelect: () => ctx.setSetting?.(field.key, nextOpt.value)
        })
      } else {
        const prefix = field.menuOptionPrefix || ''
        for (let j = 0; j < opts.length; j++) {
          const opt = opts[j]
          items.push({
            id: `${baseId}-${opt.value}`,
            label: `${prefix}${opt.label}`,
            icon: cur === opt.value ? 'check' : undefined,
            onSelect: () => ctx.setSetting?.(field.key, opt.value)
          })
        }
      }
    } else if (field.type === 'number') {
      items.push({
        id: baseId,
        kind: 'number',
        label: baseLabel,
        value: Number(cur !== undefined ? cur : (field.default !== undefined ? field.default : 0)),
        min: field.min,
        max: field.max,
        step: field.step !== undefined ? field.step : 1,
        keepOpen: true,
        onChange: (val) => ctx.setSetting?.(field.key, val)
      })
    } else if (field.type === 'string') {
      items.push({
        id: baseId,
        kind: 'input',
        label: baseLabel,
        value: String(cur !== undefined ? cur : ''),
        placeholder: field.placeholder || '',
        keepOpen: true,
        onChange: (val) => ctx.setSetting?.(field.key, String(val))
      })
    }
  }
  return items
}

export function registerSettingsMenuBridge(menuRegistry, settingsRegistry, specs) {
  const list = Array.isArray(specs) ? specs : specs ? [specs] : []
  const disposers = []
  for (let i = 0; i < list.length; i++) {
    const spec = list[i]
    if (!spec || typeof spec.id !== 'string' || !spec.id || typeof spec.region !== 'string' || !spec.region) {
      throw new Error('Settings menu bridge spec requires non-empty string id and region')
    }
    const priority = Number.isFinite(spec.priority) ? spec.priority : 80
    disposers.push(
      menuRegistry.register({
        id: spec.id,
        region: spec.region,
        group: spec.group || 'settings',
        priority,
        title: spec.title,
        when: spec.when,
        items: (ctx) => projectSettingsToMenuItems(settingsRegistry.getSchema({ surface: spec.region }), ctx)
      })
    )
    if (spec.sectionId) {
      disposers.push(
        menuRegistry.register({
          id: `${spec.id}.link`,
          region: spec.region,
          group: 'settings-link',
          priority: priority + 10,
          when: spec.when,
          items: (ctx) =>
            typeof ctx.openSettings === 'function'
              ? [
                  {
                    id: `ctx-open-settings-${spec.sectionId}`,
                    label: spec.settingsLabel || 'Settings...',
                    icon: 'settings',
                    onSelect: () => ctx.openSettings(spec.sectionId)
                  }
                ]
              : []
        })
      )
    }
  }
  let disposed = false
  return function dispose() {
    if (disposed) return false
    disposed = true
    for (let i = 0; i < disposers.length; i++) disposers[i]()
    return true
  }
}
