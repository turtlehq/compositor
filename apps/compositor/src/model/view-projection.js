// View projection resolver for Horizon pane wells (TRL-68).
// Maps viewUris + tab icon/meta to prose | terminal | browser | harness renderers.

export const BROWSER_HOST_ALLOWLIST = new Set(['example.com', 'trellis.computer', 'www.example.com'])

/** Web fetch paths for known file:// fixture URIs. */
export const PROSE_URI_FETCH_PATH = {
  'file://DESIGN.md': '/DESIGN.md',
  'file://packages/svelte-qml/docs/horizon.md': '/packages/svelte-qml/docs/horizon.md'
}

/** Bundled markdown for Qt and offline fallback (v0 fixtures). */
export const PROSE_URI_FIXTURES = {
  'file://DESIGN.md':
    '# Turtle UI design contract\n\nHorizon stage tokens and pane chrome for compositor dogfood.',
  'file://packages/svelte-qml/docs/horizon.md':
    '# Horizon Stage\n\nQt + web compositor map for TurtleOS shell development.'
}

export const TERMINAL_URI_FIXTURES = {
  'terminal://local': [
    '$ turtle-agent --pair PAIR-DEMO',
    'connected · workspace horizon',
    'ready'
  ],
  'terminal://demo': [
    '$ desk.applyRecipe coding',
    'Applied desk recipe "coding" (3 panes, 5 tabs).',
    '$ _'
  ],
  'terminal://workspace': [
    '$ echo "Horizon workspace shell"',
    '3 panes · agent ready',
    '$ _'
  ],
  'command://status': ['$ /status', 'Stage: 3 panes · agent lens available']
}

function trimUri(raw) {
  return typeof raw === 'string' ? raw.trim() : ''
}

function lowerHost(url) {
  try {
    const u = new URL(url)
    return u.hostname.toLowerCase()
  } catch {
    return ''
  }
}

function isMarkdownFile(uri) {
  const u = uri.toLowerCase()
  return u.endsWith('.md') || u.endsWith('.markdown')
}

/** URIs entity.open may bind even when not in ENTITY_SCHEMES. */
export function isBindableViewUri(raw) {
  const uri = trimUri(raw)
  if (!uri) return false
  if (uri.startsWith('terminal://') || uri.startsWith('command://')) return true
  if (uri.startsWith('https://')) {
    const host = lowerHost(uri)
    return Boolean(host && BROWSER_HOST_ALLOWLIST.has(host))
  }
  return false
}

/**
 * @param {string} uri
 * @param {{ icon?: string, meta?: Record<string, unknown> }} [ctx]
 * @returns {{ kind: 'prose'|'terminal'|'browser'|'harness', uri: string, fetchPath?: string }}
 */
export function resolveViewProjection(uri, ctx = {}) {
  const raw = trimUri(uri)
  const icon = typeof ctx.icon === 'string' ? ctx.icon.trim() : ''
  const meta = ctx.meta && typeof ctx.meta === 'object' ? ctx.meta : {}
  const viewKind = typeof meta.viewKind === 'string' ? meta.viewKind.trim().toLowerCase() : ''

  if (viewKind === 'prose' || viewKind === 'terminal' || viewKind === 'browser') {
    return { kind: viewKind, uri: raw || defaultUriForKind(viewKind, icon) }
  }

  if (raw) {
    if (raw.startsWith('https://')) {
      const host = lowerHost(raw)
      if (host && BROWSER_HOST_ALLOWLIST.has(host)) return { kind: 'browser', uri: raw }
      return { kind: 'harness', uri: raw }
    }
    if (raw.startsWith('terminal://') || raw.startsWith('command://')) {
      return { kind: 'terminal', uri: raw }
    }
    if (raw.startsWith('file://') && isMarkdownFile(raw)) {
      return {
        kind: 'prose',
        uri: raw,
        fetchPath: PROSE_URI_FETCH_PATH[raw] ?? null
      }
    }
  }

  if (!raw && icon === 'terminal') {
    return { kind: 'terminal', uri: 'terminal://local' }
  }

  return { kind: 'harness', uri: raw }
}

function defaultUriForKind(kind, icon) {
  if (kind === 'terminal') return icon === 'terminal' ? 'terminal://local' : 'terminal://demo'
  if (kind === 'browser') return 'https://example.com'
  return 'file://DESIGN.md'
}

export function proseFixtureMarkdown(uri) {
  return PROSE_URI_FIXTURES[uri] ?? null
}

export function terminalFixtureLines(uri) {
  const lines = TERMINAL_URI_FIXTURES[uri]
  if (Array.isArray(lines)) return lines
  if (uri && uri.startsWith('command://')) return TERMINAL_URI_FIXTURES['command://status']
  return TERMINAL_URI_FIXTURES['terminal://local']
}