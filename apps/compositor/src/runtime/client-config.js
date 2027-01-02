// Client-side onboarding profile and persisted settings for the embedded
// TurtleOS runtime (TRL-482). Pure data helpers with no platform imports so the
// Qt app, web bundle, and Node unit tests share the same shape.
// Secrets are never stored here: only `credentialRef` pointers into the OS
// keychain (`secret:<name>`), see bootstrap.js.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

export const CLIENT_CONFIG_VERSION = 1
export const DEFAULT_HUB_PORT = 4310
export const HUB_HOST = '127.0.0.1'
export const DEFAULT_LLM_MODEL = 'claude-sonnet-5-5'
export const DEFAULT_NOTIFIER = 'auto'
export const DEFAULT_VIEWER = 'auto'
export const DEFAULT_SCOPE = 'all'

export const ADMIN_KEY_SECRET_NAME = 'trellis/admin-key'
export const ADMIN_KEY_CREDENTIAL_REF = `secret:${ADMIN_KEY_SECRET_NAME}`
export const PAIRING_TICKET_SECRET_NAME = 'pairing/ticket'
export const PAIRING_TICKET_CREDENTIAL_REF = `secret:${PAIRING_TICKET_SECRET_NAME}`

// Mirrors turtle-brief's DEFAULT_CONFIG (packages/turtle-brief/src/config.ts).
export const MUTED_SENDERS = [
  'noreply@medium.com',
  'newsletter@',
  'marketing@',
  'digest-noreply@',
  'notifications@github.com'
]

export const DEFAULT_BRIEF_CONFIG = {
  ownerName: 'the user',
  draftTo: '',
  llmCommand: '',
  llmModel: DEFAULT_LLM_MODEL,
  llmArgs: [],
  notifier: DEFAULT_NOTIFIER,
  viewer: DEFAULT_VIEWER,
  scope: DEFAULT_SCOPE,
  calendarLookaheadDays: 3,
  calendarLookbackHours: 2,
  mailLookbackHours: 48,
  mailOpenLoopDays: 10,
  noteLookbackDays: 14,
  maxMailCandidates: 35,
  maxNotes: 12,
  maxRepos: 6,
  maxWorkIssues: 12,
  focusAreas: [],
  pinnedRepos: [],
  mutedSenders: MUTED_SENDERS.slice()
}

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function str(value, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function trimmed(value, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback
}

function stringList(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (let i = 0; i < value.length; i++) {
    if (typeof value[i] === 'string' && value[i].trim()) out.push(value[i].trim())
  }
  return out
}

function validPort(value, fallback = DEFAULT_HUB_PORT) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : fallback
}

/** Parse "Name: kw, kw; Other: kw" into `[{ name, keywords }]` (mirrors turtle-brief). */
export function parseFocusAreas(input) {
  const out = []
  const parts = String(input || '').split(';')
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i].trim()
    if (!entry) continue
    const colon = entry.indexOf(':')
    const name = (colon >= 0 ? entry.slice(0, colon) : entry).trim()
    if (!name) continue
    const kwRaw = colon >= 0 ? entry.slice(colon + 1) : name
    const kwParts = kwRaw.split(',')
    const keywords = []
    for (let j = 0; j < kwParts.length; j++) {
      const kw = kwParts[j].trim().toLowerCase()
      if (kw && keywords.indexOf(kw) === -1) keywords.push(kw)
    }
    out.push({ name, keywords: keywords.length ? keywords : [name.toLowerCase()] })
  }
  return out
}

/** Inverse of parseFocusAreas for editing in onboarding. */
export function formatFocusAreas(areas) {
  if (!Array.isArray(areas)) return ''
  const parts = []
  for (let i = 0; i < areas.length; i++) {
    const area = areas[i]
    if (!area || typeof area !== 'object') continue
    const name = str(area.name).trim()
    if (!name) continue
    const keywords = stringList(area.keywords)
    parts.push(`${name}: ${keywords.join(', ')}`)
  }
  return parts.join('; ')
}

export function parsePinnedRepos(input) {
  const parts = String(input || '').split(',')
  const out = []
  for (let i = 0; i < parts.length; i++) {
    const repo = parts[i].trim()
    if (repo && out.indexOf(repo) === -1) out.push(repo)
  }
  return out
}

/** Render `sources.jsonc` the way `turtle-brief onboard` does. */
export function renderSourcesJsonc(config) {
  const header = [
    '{',
    '  // turtle-brief sourcing config. Written by `turtle-brief onboard`; edit freely or rerun with --force.'
  ]
  const body = JSON.stringify(config, null, 2).split('\n')
  return header.concat(body.slice(1)).join('\n') + '\n'
}

/** Build a full BriefConfig from onboarding answers merged over `base`. */
export function buildBriefConfig(answers = {}, base = {}) {
  const src = isPlainObject(base) ? base : {}
  const a = isPlainObject(answers) ? answers : {}
  const cfg = {
    ownerName: trimmed(src.ownerName, DEFAULT_BRIEF_CONFIG.ownerName) || DEFAULT_BRIEF_CONFIG.ownerName,
    draftTo: trimmed(src.draftTo, ''),
    llmCommand: trimmed(src.llmCommand, ''),
    llmModel: trimmed(src.llmModel, DEFAULT_LLM_MODEL) || DEFAULT_LLM_MODEL,
    llmArgs: stringList(src.llmArgs),
    notifier: trimmed(src.notifier, DEFAULT_NOTIFIER) || DEFAULT_NOTIFIER,
    viewer: trimmed(src.viewer, DEFAULT_VIEWER) || DEFAULT_VIEWER,
    scope: trimmed(src.scope, DEFAULT_SCOPE) || DEFAULT_SCOPE,
    calendarLookaheadDays: Number.isFinite(src.calendarLookaheadDays) ? src.calendarLookaheadDays : 3,
    calendarLookbackHours: Number.isFinite(src.calendarLookbackHours) ? src.calendarLookbackHours : 2,
    mailLookbackHours: Number.isFinite(src.mailLookbackHours) ? src.mailLookbackHours : 48,
    mailOpenLoopDays: Number.isFinite(src.mailOpenLoopDays) ? src.mailOpenLoopDays : 10,
    noteLookbackDays: Number.isFinite(src.noteLookbackDays) ? src.noteLookbackDays : 14,
    maxMailCandidates: Number.isFinite(src.maxMailCandidates) ? src.maxMailCandidates : 35,
    maxNotes: Number.isFinite(src.maxNotes) ? src.maxNotes : 12,
    maxRepos: Number.isFinite(src.maxRepos) ? src.maxRepos : 6,
    maxWorkIssues: Number.isFinite(src.maxWorkIssues) ? src.maxWorkIssues : 12,
    focusAreas: Array.isArray(src.focusAreas) ? src.focusAreas.slice() : [],
    pinnedRepos: stringList(src.pinnedRepos),
    mutedSenders: stringList(src.mutedSenders).length ? stringList(src.mutedSenders) : MUTED_SENDERS.slice()
  }
  if (a.ownerName !== undefined) cfg.ownerName = trimmed(a.ownerName, '') || DEFAULT_BRIEF_CONFIG.ownerName
  if (a.draftTo !== undefined) cfg.draftTo = trimmed(a.draftTo, '')
  if (a.llmCommand !== undefined) cfg.llmCommand = trimmed(a.llmCommand, '')
  if (a.llmModel !== undefined) cfg.llmModel = trimmed(a.llmModel, '') || DEFAULT_LLM_MODEL
  if (a.llmArgs !== undefined) cfg.llmArgs = stringList(a.llmArgs)
  if (a.notifier !== undefined) cfg.notifier = trimmed(a.notifier, '') || DEFAULT_NOTIFIER
  if (a.viewer !== undefined) cfg.viewer = trimmed(a.viewer, '') || DEFAULT_VIEWER
  if (a.scope !== undefined) cfg.scope = trimmed(a.scope, '') || DEFAULT_SCOPE
  if (a.focusAreas !== undefined) {
    cfg.focusAreas = Array.isArray(a.focusAreas) ? a.focusAreas.slice() : parseFocusAreas(a.focusAreas)
  }
  if (a.pinnedRepos !== undefined) {
    cfg.pinnedRepos = Array.isArray(a.pinnedRepos) ? stringList(a.pinnedRepos) : parsePinnedRepos(a.pinnedRepos)
  }
  if (a.mutedSenders !== undefined) cfg.mutedSenders = stringList(a.mutedSenders)
  return cfg
}

export function defaultClientConfig() {
  return {
    version: CLIENT_CONFIG_VERSION,
    onboarded: false,
    onboardingCompletedAt: '',
    profile: { ownerName: '', draftTo: '' },
    focusAreas: '',
    pinnedRepos: '',
    scope: DEFAULT_SCOPE,
    llm: { command: '', model: DEFAULT_LLM_MODEL, args: [] },
    notifier: DEFAULT_NOTIFIER,
    viewer: DEFAULT_VIEWER,
    roots: { briefsDir: '', notesDir: '', reposDir: '' },
    connectors: { mail: true, calendar: true, repos: true, notes: true },
    pairing: { host: '', ticketRef: '' },
    runtime: {
      hubUrl: '',
      port: DEFAULT_HUB_PORT,
      hubDir: '',
      hubConfigFile: '',
      adminKeyCredentialRef: ADMIN_KEY_CREDENTIAL_REF
    }
  }
}

/** Coerce a parsed client.json into the current shape; unknown/secret fields are dropped. */
export function normalizeClientConfig(raw) {
  const base = defaultClientConfig()
  if (!isPlainObject(raw)) return base
  const profile = isPlainObject(raw.profile) ? raw.profile : {}
  const llm = isPlainObject(raw.llm) ? raw.llm : {}
  const roots = isPlainObject(raw.roots) ? raw.roots : {}
  const connectors = isPlainObject(raw.connectors) ? raw.connectors : {}
  const pairing = isPlainObject(raw.pairing) ? raw.pairing : {}
  const runtime = isPlainObject(raw.runtime) ? raw.runtime : {}

  base.onboarded = raw.onboarded === true
  base.onboardingCompletedAt = str(raw.onboardingCompletedAt)
  base.profile.ownerName = str(profile.ownerName)
  base.profile.draftTo = str(profile.draftTo)
  if (typeof raw.focusAreas === 'string') base.focusAreas = raw.focusAreas
  else if (Array.isArray(raw.focusAreas)) base.focusAreas = formatFocusAreas(raw.focusAreas)
  if (typeof raw.pinnedRepos === 'string') base.pinnedRepos = raw.pinnedRepos
  else if (Array.isArray(raw.pinnedRepos)) base.pinnedRepos = stringList(raw.pinnedRepos).join(', ')
  base.scope = trimmed(raw.scope, DEFAULT_SCOPE) || DEFAULT_SCOPE
  base.llm.command = str(llm.command)
  base.llm.model = trimmed(llm.model, DEFAULT_LLM_MODEL) || DEFAULT_LLM_MODEL
  base.llm.args = stringList(llm.args)
  base.notifier = trimmed(raw.notifier, DEFAULT_NOTIFIER) || DEFAULT_NOTIFIER
  base.viewer = trimmed(raw.viewer, DEFAULT_VIEWER) || DEFAULT_VIEWER
  base.roots.briefsDir = str(roots.briefsDir)
  base.roots.notesDir = str(roots.notesDir)
  base.roots.reposDir = str(roots.reposDir)
  const connectorKeys = ['mail', 'calendar', 'repos', 'notes']
  for (let i = 0; i < connectorKeys.length; i++) {
    const key = connectorKeys[i]
    if (typeof connectors[key] === 'boolean') base.connectors[key] = connectors[key]
  }
  base.pairing.host = str(pairing.host)
  base.pairing.ticketRef = str(pairing.ticketRef)
  base.runtime.hubUrl = str(runtime.hubUrl)
  base.runtime.port = validPort(runtime.port, DEFAULT_HUB_PORT)
  base.runtime.hubDir = str(runtime.hubDir)
  base.runtime.hubConfigFile = str(runtime.hubConfigFile)
  base.runtime.adminKeyCredentialRef = ADMIN_KEY_CREDENTIAL_REF
  return base
}

export function serializeClientConfig(config) {
  return JSON.stringify(normalizeClientConfig(config), null, 2) + '\n'
}

export function answersFromClientConfig(config) {
  const c = normalizeClientConfig(config)
  return {
    ownerName: c.profile.ownerName,
    draftTo: c.profile.draftTo,
    focusAreas: c.focusAreas,
    pinnedRepos: c.pinnedRepos,
    scope: c.scope,
    llmCommand: c.llm.command,
    llmModel: c.llm.model,
    notifier: c.notifier,
    viewer: c.viewer,
    briefsDir: c.roots.briefsDir,
    notesDir: c.roots.notesDir,
    reposDir: c.roots.reposDir,
    connectors: { ...c.connectors },
    pairingHost: c.pairing.host,
    pairingTicketRef: c.pairing.ticketRef
  }
}

/**
 * Apply onboarding answers to a client config. `answers.pairingTicket` is never
 * written here; callers store the ticket in the keychain and pass
 * `opts.pairingTicketRef` (or `opts.clearPairingTicket`).
 */
export function applyOnboardingAnswers(current, answers = {}, opts = {}) {
  const next = normalizeClientConfig(current)
  const a = isPlainObject(answers) ? answers : {}
  if (a.ownerName !== undefined) next.profile.ownerName = trimmed(a.ownerName, '')
  if (a.draftTo !== undefined) next.profile.draftTo = trimmed(a.draftTo, '')
  if (a.focusAreas !== undefined) {
    next.focusAreas = Array.isArray(a.focusAreas) ? formatFocusAreas(a.focusAreas) : str(a.focusAreas).trim()
  }
  if (a.pinnedRepos !== undefined) {
    next.pinnedRepos = Array.isArray(a.pinnedRepos)
      ? stringList(a.pinnedRepos).join(', ')
      : str(a.pinnedRepos).trim()
  }
  if (a.scope !== undefined) next.scope = trimmed(a.scope, DEFAULT_SCOPE) || DEFAULT_SCOPE
  if (a.llmCommand !== undefined) next.llm.command = trimmed(a.llmCommand, '')
  if (a.llmModel !== undefined) next.llm.model = trimmed(a.llmModel, '') || DEFAULT_LLM_MODEL
  if (a.llmArgs !== undefined) next.llm.args = stringList(a.llmArgs)
  if (a.notifier !== undefined) next.notifier = trimmed(a.notifier, DEFAULT_NOTIFIER) || DEFAULT_NOTIFIER
  if (a.viewer !== undefined) next.viewer = trimmed(a.viewer, DEFAULT_VIEWER) || DEFAULT_VIEWER
  if (a.briefsDir !== undefined) next.roots.briefsDir = trimmed(a.briefsDir, '')
  if (a.notesDir !== undefined) next.roots.notesDir = trimmed(a.notesDir, '')
  if (a.reposDir !== undefined) next.roots.reposDir = trimmed(a.reposDir, '')
  const incomingConnectors = isPlainObject(a.connectors) ? a.connectors : null
  if (incomingConnectors) {
    const connectorKeys = ['mail', 'calendar', 'repos', 'notes']
    for (let i = 0; i < connectorKeys.length; i++) {
      const key = connectorKeys[i]
      if (typeof incomingConnectors[key] === 'boolean') next.connectors[key] = incomingConnectors[key]
    }
  }
  if (a.pairingHost !== undefined) next.pairing.host = trimmed(a.pairingHost, '')
  if (opts.clearPairingTicket) next.pairing.ticketRef = ''
  if (typeof opts.pairingTicketRef === 'string' && opts.pairingTicketRef.trim()) {
    next.pairing.ticketRef = opts.pairingTicketRef.trim()
  }
  next.onboarded = true
  next.onboardingCompletedAt = str(opts.now) || next.onboardingCompletedAt || new Date().toISOString()
  return next
}

/** Effective root directories: explicit client config overrides win over defaults. */
export function resolveClientRoots(config, paths = {}) {
  const c = normalizeClientConfig(config)
  return {
    briefsDir: c.roots.briefsDir || str(paths.briefsDir),
    notesDir: c.roots.notesDir || str(paths.notesDir),
    reposDir: c.roots.reposDir || str(paths.reposDir)
  }
}

/** BriefConfig for `sources.jsonc`, derived from the persisted client config. */
export function buildBriefConfigFromClient(config, base = {}) {
  const c = normalizeClientConfig(config)
  return buildBriefConfig(
    {
      ownerName: c.profile.ownerName,
      draftTo: c.profile.draftTo,
      focusAreas: c.focusAreas,
      pinnedRepos: c.pinnedRepos,
      scope: c.scope,
      llmCommand: c.llm.command,
      llmModel: c.llm.model,
      llmArgs: c.llm.args,
      notifier: c.notifier,
      viewer: c.viewer
    },
    base
  )
}
