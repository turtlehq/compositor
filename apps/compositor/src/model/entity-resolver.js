// Platform-agnostic EntityRef, projection descriptors, and multi-provider resolver
// registry for Horizon Compositor (ADR-0013 / TRL-14).
// Single resolver answers mention (@), location-bar, open-tabs (#), command (>), and
// agent queries with deterministic scoring and JSON-serializable descriptors.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

export const ENTITY_SCHEMES = ['trellis', 'file', 'command', 'tab', 'agent', 'workspace']
export const ENTITY_ACTIONS = ['open', 'split', 'insert', 'pin']

export const PROJECTION_DESCRIPTORS = {
  chip: {
    id: 'chip',
    title: 'Inline mention chip',
    surface: 'mention',
    supportsActions: ['open', 'insert']
  },
  row: {
    id: 'row',
    title: 'Palette / location row',
    surface: 'location-bar',
    supportsActions: ['open', 'split', 'pin']
  },
  card: {
    id: 'card',
    title: 'Preview / inspector card',
    surface: 'card',
    supportsActions: ['open', 'split', 'pin']
  },
  pane: {
    id: 'pane',
    title: 'Full pane host',
    surface: 'pane',
    supportsActions: ['open', 'split', 'pin']
  }
}

export const DEFAULT_GRAPH_FIXTURES = [
  {
    uri: 'trellis://entity/horizon-roadmap',
    kind: 'entity',
    title: 'Horizon Roadmap',
    subtitle: 'Trellis epic · self-editing architecture',
    icon: 'layers',
    projection: 'pane',
    meta: { type: 'Epic', source: 'fixture' }
  },
  {
    uri: 'trellis://entity/design-tokens',
    kind: 'entity',
    title: 'Design Tokens',
    subtitle: 'Trellis sheet · HL glass palette & spacing',
    icon: 'file',
    projection: 'card',
    meta: { type: 'Sheet', source: 'fixture' }
  },
  {
    uri: 'agent://main',
    kind: 'agent',
    title: 'Turtle agent',
    subtitle: 'In-shell assistant & StageCommands tool host',
    icon: 'terminal',
    projection: 'pane',
    meta: { source: 'fixture' }
  }
]

export const DEFAULT_FILE_FIXTURES = [
  { uri: 'file://DESIGN.md', kind: 'file', title: 'DESIGN.md', subtitle: 'Design tokens and visual contract', icon: 'file', projection: 'pane' },
  { uri: 'file://apps/compositor/src/App.svelte', kind: 'file', title: 'App.svelte', subtitle: 'Horizon shell orchestration', icon: 'code', projection: 'pane' },
  { uri: 'file://packages/svelte-qml/docs/horizon.md', kind: 'file', title: 'horizon.md', subtitle: 'Horizon Stage map (Qt + web)', icon: 'file', projection: 'pane' }
]

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function cloneJson(v) {
  if (v === undefined) return undefined
  return JSON.parse(JSON.stringify(v))
}

function defaultIconForScheme(scheme) {
  if (scheme === 'command') return 'terminal'
  if (scheme === 'agent') return 'terminal'
  if (scheme === 'workspace') return 'layers'
  if (scheme === 'trellis') return 'layers'
  if (scheme === 'file') return 'code'
  return 'file'
}

export function parseEntityUri(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'URI must be a string' }
  }
  const uri = raw.trim()
  const match = /^([a-z][a-z0-9+.-]*):\/\/(.+)$/.exec(uri)
  if (!match) {
    return { ok: false, error: `Invalid entity URI "${uri}"` }
  }
  const scheme = match[1].toLowerCase()
  if (ENTITY_SCHEMES.indexOf(scheme) === -1) {
    return { ok: false, error: `Unsupported entity scheme "${scheme}"` }
  }
  const body = match[2].replace(/^\/+/, '').replace(/\/+$/, '')
  if (!body) {
    return { ok: false, error: `Entity URI "${uri}" is missing an identifier` }
  }
  let kind = scheme
  let id = body
  if (scheme === 'trellis') {
    const slash = body.indexOf('/')
    if (slash > 0 && slash < body.length - 1) {
      kind = body.slice(0, slash)
      id = body.slice(slash + 1)
    } else {
      kind = 'entity'
      id = body
    }
  }
  return { ok: true, uri: `${scheme}://${body}`, scheme, kind, id }
}

export function isValidEntityUri(raw) {
  return parseEntityUri(raw).ok
}

export function formatEntityUri({ scheme, kind, id }) {
  const s = typeof scheme === 'string' ? scheme.trim().toLowerCase() : ''
  const cleanId = typeof id === 'string' ? id.trim().replace(/^\/+/, '').replace(/\/+$/, '') : ''
  if (!s || ENTITY_SCHEMES.indexOf(s) === -1 || !cleanId) return null
  if (s === 'trellis') {
    const k = typeof kind === 'string' && kind.trim() ? kind.trim().replace(/^\/+|\/+$/g, '') : 'entity'
    return `trellis://${k}/${cleanId}`
  }
  return `${s}://${cleanId}`
}

export function createEntityRef(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'EntityRef must be an object' }
  }
  const parsed = parseEntityUri(raw.uri)
  if (!parsed.ok) return parsed
  const projId = typeof raw.projection === 'string' && PROJECTION_DESCRIPTORS[raw.projection] ? raw.projection : 'row'
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : parsed.id
  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle : ''
  const icon = typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim() : defaultIconForScheme(parsed.scheme)
  const kind = typeof raw.kind === 'string' && raw.kind.trim() ? raw.kind.trim() : parsed.kind
  const ref = {
    uri: parsed.uri,
    scheme: parsed.scheme,
    kind,
    id: parsed.id,
    title,
    subtitle,
    icon,
    projection: projId,
    meta: isPlainObject(raw.meta) ? cloneJson(raw.meta) : {}
  }
  return { ok: true, ref }
}

function scoreRef(ref, needle) {
  if (!needle) return 10
  const uri = ref.uri.toLowerCase()
  const id = ref.id.toLowerCase()
  const title = ref.title.toLowerCase()
  const sub = ref.subtitle.toLowerCase()
  if (uri === needle || id === needle) return 100
  if (title === needle) return 95
  if (title.indexOf(needle) === 0) return 80
  if (id.indexOf(needle) === 0) return 75
  if (title.indexOf(needle) !== -1) return 60
  if (uri.indexOf(needle) !== -1) return 50
  if (sub.indexOf(needle) !== -1) return 30
  return 0
}

function parseQueryAndSurface(rawQuery, ctx = {}) {
  let query = typeof rawQuery === 'string' ? rawQuery.trim() : ''
  let surface = typeof ctx.surface === 'string' && ctx.surface ? ctx.surface : 'location-bar'
  let preferredProviders = Array.isArray(ctx.providers) && ctx.providers.length > 0 ? ctx.providers.slice() : null

  if (query.indexOf('@') === 0) {
    query = query.slice(1).trim()
    surface = 'mention'
    if (!preferredProviders) preferredProviders = ['tabs', 'graph', 'files', 'recents']
  } else if (query.indexOf('>') === 0) {
    query = query.slice(1).trim()
    if (!preferredProviders) preferredProviders = ['commands']
  } else if (query.indexOf('#') === 0) {
    query = query.slice(1).trim()
    surface = 'open-tabs'
    if (!preferredProviders) preferredProviders = ['tabs']
  } else if (!preferredProviders && surface === 'open-tabs') {
    preferredProviders = ['tabs']
  }

  return { query, needle: query.toLowerCase(), surface, preferredProviders }
}

export function createEntityResolverRegistry() {
  const providers = []

  function registerProvider(def) {
    if (!isPlainObject(def) || typeof def.id !== 'string' || !def.id.trim() || typeof def.search !== 'function') {
      throw new TypeError('Provider requires an id string and a search(query, ctx) function')
    }
    const entry = {
      id: def.id.trim(),
      title: typeof def.title === 'string' && def.title.trim() ? def.title.trim() : def.id.trim(),
      priority: Number.isFinite(def.priority) ? def.priority : 50,
      kinds: Array.isArray(def.kinds) ? def.kinds.slice() : [],
      search: def.search
    }
    unregisterProvider(entry.id)
    providers.push(entry)
    return entry.id
  }

  function unregisterProvider(id) {
    for (let i = providers.length - 1; i >= 0; i--) {
      if (providers[i].id === id) providers.splice(i, 1)
    }
  }

  function listProviders() {
    const out = []
    for (let i = 0; i < providers.length; i++) {
      const p = providers[i]
      out.push({ id: p.id, title: p.title, priority: p.priority, kinds: p.kinds.slice() })
    }
    out.sort((a, b) => (b.priority !== a.priority ? b.priority - a.priority : a.id.localeCompare(b.id)))
    return out
  }

  function resolve(rawQuery = '', ctx = {}) {
    const { query, needle, surface, preferredProviders } = parseQueryAndSurface(rawQuery, ctx)
    const kindFilter = Array.isArray(ctx.kinds) && ctx.kinds.length > 0 ? ctx.kinds : null
    const limit = Number.isInteger(ctx.limit) && ctx.limit > 0 ? ctx.limit : 20

    const byUri = {}
    const candidates = []
    const byProvider = {}

    for (let i = 0; i < providers.length; i++) {
      const p = providers[i]
      if (preferredProviders && preferredProviders.indexOf(p.id) === -1) continue
      let rawList = []
      try {
        const res = p.search(query, { ...ctx, surface, needle })
        if (Array.isArray(res)) rawList = res
      } catch {
        continue
      }
      let kept = 0
      for (let j = 0; j < rawList.length; j++) {
        const built = createEntityRef(rawList[j])
        if (!built.ok) continue
        const ref = built.ref
        if (kindFilter && kindFilter.indexOf(ref.kind) === -1) continue
        const score = scoreRef(ref, needle)
        if (score <= 0) continue
        const existing = byUri[ref.uri]
        if (existing) {
          if (score > existing.score || (score === existing.score && p.priority > existing.priority)) {
            existing.score = score
            existing.priority = p.priority
            existing.provider = p.id
            existing.ref = ref
          }
          continue
        }
        const item = { score, priority: p.priority, provider: p.id, ref }
        byUri[ref.uri] = item
        candidates.push(item)
        kept += 1
      }
      byProvider[p.id] = kept
    }

    candidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      if (b.priority !== a.priority) return b.priority - a.priority
      const tCmp = a.ref.title.localeCompare(b.ref.title)
      if (tCmp !== 0) return tCmp
      return a.ref.uri.localeCompare(b.ref.uri)
    })

    const sliced = candidates.slice(0, limit).map((c) => c.ref)
    return {
      query,
      surface,
      items: sliced,
      total: candidates.length,
      byProvider
    }
  }

  function resolveUri(rawUri, ctx = {}) {
    const parsed = parseEntityUri(rawUri)
    if (!parsed.ok) return null
    const res = resolve(parsed.uri, { ...ctx, limit: 50 })
    for (let i = 0; i < res.items.length; i++) {
      if (res.items[i].uri === parsed.uri) return res.items[i]
    }
    const fallback = createEntityRef({
      uri: parsed.uri,
      kind: parsed.kind,
      title: parsed.id,
      subtitle: parsed.scheme,
      icon: defaultIconForScheme(parsed.scheme),
      projection: 'pane'
    })
    return fallback.ok ? fallback.ref : null
  }

  return {
    registerProvider,
    unregisterProvider,
    listProviders,
    resolve,
    resolveUri
  }
}

function collectViewIdsFromNode(node, out) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node.tabs)) {
    for (let i = 0; i < node.tabs.length; i++) {
      if (typeof node.tabs[i] === 'string') out.push(node.tabs[i])
    }
    return
  }
  if (Array.isArray(node.views)) {
    for (let i = 0; i < node.views.length; i++) {
      collectViewIdsFromNode(node.views[i], out)
    }
  }
}

export function createHorizonEntityResolver(opts = {}) {
  const registry = createEntityResolverRegistry()

  // 1. Open tabs
  registry.registerProvider({
    id: 'tabs',
    title: 'Open tabs',
    priority: 90,
    kinds: ['tab', 'entity', 'file', 'agent'],
    search: () => {
      const snap = typeof opts.getSnapshot === 'function' ? opts.getSnapshot() : null
      if (!snap || !Array.isArray(snap.desks)) return []
      const titles = isPlainObject(snap.viewTitles) ? snap.viewTitles : {}
      const icons = isPlainObject(snap.viewIcons) ? snap.viewIcons : {}
      const uris = isPlainObject(snap.viewUris) ? snap.viewUris : {}
      const names = Array.isArray(snap.deskNames) ? snap.deskNames : []
      const out = []
      const seen = {}
      for (let d = 0; d < snap.desks.length; d++) {
        const desk = snap.desks[d]
        const vids = []
        collectViewIdsFromNode(desk && desk.root, vids)
        const deskLabel = names[d] || `Workspace ${d + 1}`
        for (let i = 0; i < vids.length; i++) {
          const vid = vids[i]
          if (seen[vid]) continue
          seen[vid] = true
          const boundUri = typeof uris[vid] === 'string' && isValidEntityUri(uris[vid]) ? uris[vid] : `tab://${vid}`
          out.push({
            uri: boundUri,
            kind: 'tab',
            title: titles[vid] || vid,
            subtitle: `Open in ${deskLabel}`,
            icon: icons[vid] || 'file',
            projection: 'row',
            meta: { viewId: vid, deskIndex: d }
          })
        }
      }
      return out
    }
  })

  // 2. Recents
  registry.registerProvider({
    id: 'recents',
    title: 'Recent entities',
    priority: 80,
    search: () => {
      const list = typeof opts.getRecents === 'function' ? opts.getRecents() : []
      return Array.isArray(list) ? list : []
    }
  })

  // 3. Stage commands
  registry.registerProvider({
    id: 'commands',
    title: 'Commands',
    priority: 70,
    kinds: ['command'],
    search: () => {
      const cmds = typeof opts.listCommands === 'function' ? opts.listCommands() : []
      if (!Array.isArray(cmds)) return []
      const out = []
      for (let i = 0; i < cmds.length; i++) {
        const c = cmds[i]
        if (!c || typeof c.id !== 'string') continue
        out.push({
          uri: `command://${c.id}`,
          kind: 'command',
          title: c.title || c.id,
          subtitle: c.summary || c.id,
          icon: 'terminal',
          projection: 'row',
          meta: { commandId: c.id, mutating: Boolean(c.mutating) }
        })
      }
      return out
    }
  })

  // 4. Trellis graph entities
  registry.registerProvider({
    id: 'graph',
    title: 'Trellis graph',
    priority: 60,
    kinds: ['entity', 'agent'],
    search: () => {
      if (typeof opts.getGraphEntities === 'function') {
        const supplied = opts.getGraphEntities()
        if (Array.isArray(supplied)) return supplied
      }
      return DEFAULT_GRAPH_FIXTURES
    }
  })

  // 5. Files
  registry.registerProvider({
    id: 'files',
    title: 'Workspace files',
    priority: 50,
    kinds: ['file'],
    search: () => {
      if (typeof opts.getFiles === 'function') {
        const supplied = opts.getFiles()
        if (Array.isArray(supplied)) return supplied
      }
      return DEFAULT_FILE_FIXTURES
    }
  })

  return registry
}

export function executeEntityAction(action, refOrUri, { stageBus } = {}) {
  if (ENTITY_ACTIONS.indexOf(action) === -1) {
    return { ok: false, error: { code: 'invalidAction', message: `Action must be one of ${ENTITY_ACTIONS.join(', ')}` } }
  }
  const uri = typeof refOrUri === 'string' ? refOrUri : (refOrUri && refOrUri.uri)
  const parsed = parseEntityUri(uri)
  if (!parsed.ok) {
    return { ok: false, error: { code: 'invalidUri', message: parsed.error } }
  }
  const title = (refOrUri && typeof refOrUri === 'object' && typeof refOrUri.title === 'string' && refOrUri.title) || parsed.id
  const icon = (refOrUri && typeof refOrUri === 'object' && typeof refOrUri.icon === 'string' && refOrUri.icon) || defaultIconForScheme(parsed.scheme)

  if (action === 'insert') {
    return {
      ok: true,
      data: {
        action: 'insert',
        uri: parsed.uri,
        title,
        mentionText: `@[${title}](${parsed.uri})`
      }
    }
  }

  if (!stageBus || typeof stageBus.runCommand !== 'function') {
    return { ok: false, error: { code: 'notAvailable', message: 'Stage command bus is not available' } }
  }

  if (parsed.scheme === 'command') {
    return stageBus.runCommand(parsed.id, {})
  }

  return stageBus.runCommand('entity.open', {
    uri: parsed.uri,
    title,
    icon,
    action
  })
}
