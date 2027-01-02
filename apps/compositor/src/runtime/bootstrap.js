// Bootstrap the embedded TurtleOS local runtime (TRL-482).
//
// On a native Qt launch this:
//   1. resolves portable paths + capabilities from `#platform`
//   2. loads/creates `client.json` (0600) with onboarding profile + credentialRefs
//   3. ensures the local hub `.trellis-db.json` (0600) has a per-install admin
//      key minted locally and stored in the OS keychain (client never persists
//      raw secrets)
//   4. mints a per-launch loopback token at `launchTokenFile` (0600)
//   5. spawns the local hub bound to 127.0.0.1 with health checks + restart
//      supervision, and exposes service state/health/log events
//   6. completes in-app onboarding: writes `sources.jsonc`, keeps/creates
//      `prompt.md`, stores optional pairing ticket in the keychain, notifies.
//
// Web (no native runtime) gets a skipped controller with every capability
// reported absent. Everything is injectable for Node tests.

import { KEYCHAIN_SERVICE, RUNTIME_DIR_MODE, RUNTIME_FILE_MODE } from '@turtle/svelte-qml/runtime-api.js'
import {
  ADMIN_KEY_CREDENTIAL_REF,
  ADMIN_KEY_SECRET_NAME,
  DEFAULT_HUB_PORT,
  HUB_HOST,
  PAIRING_TICKET_CREDENTIAL_REF,
  PAIRING_TICKET_SECRET_NAME,
  applyOnboardingAnswers,
  buildBriefConfigFromClient,
  defaultClientConfig,
  normalizeClientConfig,
  resolveClientRoots,
  renderSourcesJsonc,
  serializeClientConfig
} from './client-config.js'
import { PROMPT_TEMPLATE } from './prompt-template.js'
import { HUB_SERVICE_NAME, buildHubServiceConfig, resolveRuntimeBinary } from './runtime-resolver.js'
import { createPlatformRuntime } from './platform-runtime.js'

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function hasMethod(obj, name) {
  return Boolean(obj && typeof obj[name] === 'function')
}

function errorText(err) {
  if (!err) return 'unknown error'
  if (typeof err === 'string') return err
  return err.message ? String(err.message) : String(err)
}

function hubPort(value, fallback) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : fallback
}

function parseJsonObject(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw)
    return isPlainObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** Load `client.json`; missing file yields defaults, malformed file records an error. */
export function loadClientConfig(runtime, paths = {}) {
  const file = typeof paths.clientConfigFile === 'string' ? paths.clientConfigFile : ''
  if (!file || !hasMethod(runtime, 'runtimeFileExists') || !runtime.runtimeFileExists(file)) {
    return { config: defaultClientConfig(), existed: false, error: null, raw: '' }
  }
  const raw = hasMethod(runtime, 'readRuntimeFile') ? String(runtime.readRuntimeFile(file) || '') : ''
  if (!raw.trim()) {
    return { config: defaultClientConfig(), existed: true, error: null, raw }
  }
  try {
    const parsed = JSON.parse(raw)
    return { config: normalizeClientConfig(parsed), existed: true, error: null, raw }
  } catch (err) {
    return {
      config: defaultClientConfig(),
      existed: true,
      error: `client config is not valid JSON: ${errorText(err)}`,
      raw
    }
  }
}

export function saveClientConfig(runtime, paths = {}, config) {
  const file = typeof paths.clientConfigFile === 'string' ? paths.clientConfigFile : ''
  if (!file || !hasMethod(runtime, 'writeRuntimeFile')) return false
  if (paths.configDir && hasMethod(runtime, 'ensureRuntimeDir')) {
    try {
      runtime.ensureRuntimeDir(paths.configDir, RUNTIME_DIR_MODE)
    } catch {}
  }
  try {
    return Boolean(runtime.writeRuntimeFile(file, serializeClientConfig(config), RUNTIME_FILE_MODE))
  } catch {
    return false
  }
}

/**
 * Ensure the hub's `.trellis-db.json` exists (0600), reuse or mint its admin
 * key, and mirror the key into the OS keychain. The returned `adminKey` is kept
 * in memory for the app's hub connection; persisted client config stores only
 * `adminKeyCredentialRef`.
 */
export function prepareHubConfig({ runtime, paths = {}, config } = {}) {
  const errors = []
  const hubDir = typeof paths.hubDir === 'string' ? paths.hubDir : ''
  if (hubDir && hasMethod(runtime, 'ensureRuntimeDir')) {
    try {
      if (!runtime.ensureRuntimeDir(hubDir, RUNTIME_DIR_MODE)) errors.push(`cannot create hub directory ${hubDir}`)
    } catch {
      errors.push(`cannot create hub directory ${hubDir}`)
    }
  }
  const file = typeof paths.hubConfigFile === 'string' ? paths.hubConfigFile : ''
  let existing = null
  let repaired = false
  if (file && hasMethod(runtime, 'runtimeFileExists') && runtime.runtimeFileExists(file)) {
    const raw = hasMethod(runtime, 'readRuntimeFile') ? String(runtime.readRuntimeFile(file) || '') : ''
    if (raw.trim()) {
      existing = parseJsonObject(raw)
      if (!existing) repaired = true
    } else {
      repaired = true
    }
  }
  if (repaired) errors.push('hub config was invalid and has been rewritten')

  const clientConfig = normalizeClientConfig(config)
  const port = hubPort(existing && existing.port, hubPort(clientConfig.runtime.port, DEFAULT_HUB_PORT))

  let adminKey = ''
  if (hasMethod(runtime, 'keychainRead')) {
    try {
      adminKey = String(runtime.keychainRead(KEYCHAIN_SERVICE, ADMIN_KEY_SECRET_NAME) || '').trim()
    } catch {
      adminKey = ''
    }
  }
  if (!adminKey && existing && typeof existing.apiKey === 'string') adminKey = existing.apiKey.trim()
  if (!adminKey && hasMethod(runtime, 'generateToken')) {
    try {
      adminKey = String(runtime.generateToken(32) || '').trim()
    } catch {
      adminKey = ''
    }
  }
  let jwtSecret = existing && typeof existing.jwtSecret === 'string' ? existing.jwtSecret.trim() : ''
  if (!jwtSecret && hasMethod(runtime, 'generateToken')) {
    try {
      jwtSecret = String(runtime.generateToken(32) || '').trim()
    } catch {
      jwtSecret = ''
    }
  }
  if (!adminKey) errors.push('cannot mint hub admin key')
  if (!jwtSecret) errors.push('cannot mint hub jwt secret')

  const hubConfig = {
    ...(existing || {}),
    mode: existing && typeof existing.mode === 'string' ? existing.mode : 'local',
    dbPath: existing && typeof existing.dbPath === 'string' && existing.dbPath ? existing.dbPath : hubDir,
    port,
    multiTenant: existing ? Boolean(existing.multiTenant) : false,
    apiKey: adminKey,
    jwtSecret
  }

  let wroteHubConfig = false
  if (file && hasMethod(runtime, 'writeRuntimeFile')) {
    try {
      wroteHubConfig = Boolean(runtime.writeRuntimeFile(file, JSON.stringify(hubConfig, null, 2) + '\n', RUNTIME_FILE_MODE))
    } catch {
      wroteHubConfig = false
    }
    if (!wroteHubConfig) errors.push(`cannot write hub config ${file}`)
  } else {
    errors.push('missing hub config path')
  }

  let storedInKeychain = false
  if (adminKey && hasMethod(runtime, 'keychainWrite')) {
    try {
      storedInKeychain = Boolean(runtime.keychainWrite(KEYCHAIN_SERVICE, ADMIN_KEY_SECRET_NAME, adminKey))
    } catch {
      storedInKeychain = false
    }
    if (!storedInKeychain) errors.push('cannot store hub admin key in keychain')
  }

  return { hubConfig, adminKey, port, repaired, wroteHubConfig, storedInKeychain, errors }
}

/** Mint a fresh per-launch loopback token and write it owner-only to disk. */
export function ensureLaunchToken(runtime, paths = {}) {
  const file = typeof paths.launchTokenFile === 'string' ? paths.launchTokenFile : ''
  let token = ''
  if (hasMethod(runtime, 'generateToken')) {
    try {
      token = String(runtime.generateToken(32) || '').trim()
    } catch {
      token = ''
    }
  }
  if (!token) return { ok: false, token: '', file, error: 'cannot mint launch token' }
  if (!file) return { ok: false, token, file, error: 'missing launch token path' }
  if (paths.runtimeDir && hasMethod(runtime, 'ensureRuntimeDir')) {
    try {
      runtime.ensureRuntimeDir(paths.runtimeDir, RUNTIME_DIR_MODE)
    } catch {}
  }
  let wrote = false
  if (hasMethod(runtime, 'writeRuntimeFile')) {
    try {
      wrote = Boolean(runtime.writeRuntimeFile(file, token + '\n', RUNTIME_FILE_MODE))
    } catch {
      wrote = false
    }
  }
  return { ok: wrote, token, file, error: wrote ? '' : `cannot write launch token ${file}` }
}

/** Write `sources.jsonc` from onboarding answers and create `prompt.md` if missing. */
export function writeOnboardingFiles({ runtime, paths = {}, config } = {}) {
  const errors = []
  const normalized = normalizeClientConfig(config)
  const roots = resolveClientRoots(normalized, paths)
  if (paths.configDir && hasMethod(runtime, 'ensureRuntimeDir')) {
    try {
      if (!runtime.ensureRuntimeDir(paths.configDir, RUNTIME_DIR_MODE)) errors.push(`cannot create config directory ${paths.configDir}`)
    } catch {
      errors.push(`cannot create config directory ${paths.configDir}`)
    }
  }
  const briefConfig = buildBriefConfigFromClient(normalized)
  const sourcesFile = typeof paths.sourcesFile === 'string' ? paths.sourcesFile : ''
  let wroteSources = false
  if (sourcesFile && hasMethod(runtime, 'writeRuntimeFile')) {
    try {
      wroteSources = Boolean(runtime.writeRuntimeFile(sourcesFile, renderSourcesJsonc(briefConfig), RUNTIME_FILE_MODE))
    } catch {
      wroteSources = false
    }
    if (!wroteSources) errors.push(`cannot write ${sourcesFile}`)
  }
  const promptFile = typeof paths.promptFile === 'string' ? paths.promptFile : ''
  let wrotePrompt = false
  const promptExists = Boolean(promptFile && hasMethod(runtime, 'runtimeFileExists') && runtime.runtimeFileExists(promptFile))
  if (promptFile && !promptExists && hasMethod(runtime, 'writeRuntimeFile')) {
    try {
      wrotePrompt = Boolean(runtime.writeRuntimeFile(promptFile, PROMPT_TEMPLATE, RUNTIME_FILE_MODE))
    } catch {
      wrotePrompt = false
    }
    if (!wrotePrompt) errors.push(`cannot write ${promptFile}`)
  }
  if (hasMethod(runtime, 'ensureRuntimeDir')) {
    const rootDirs = [roots.briefsDir, roots.notesDir]
    if (normalized.roots.reposDir) rootDirs.push(normalized.roots.reposDir)
    for (let i = 0; i < rootDirs.length; i++) {
      if (!rootDirs[i]) continue
      try {
        runtime.ensureRuntimeDir(rootDirs[i], RUNTIME_DIR_MODE)
      } catch {}
    }
  }
  return { wroteSources, wrotePrompt, sourcesFile, promptFile, briefConfig, errors }
}

function unavailableController(capabilities, paths) {
  const config = defaultClientConfig()
  return {
    ok: true,
    skipped: true,
    reason: 'runtime-unavailable',
    capabilities,
    paths,
    errors: [],
    openOnboarding: false,
    config,
    getConfig: () => config,
    getSnapshot: () => ({
      available: false,
      platform: capabilities.platform || paths.platform || 'web',
      keychainBackend: 'none',
      notificationsAvailable: false,
      state: 'unavailable',
      healthy: false,
      hubUrl: '',
      port: 0,
      binary: '',
      binarySource: '',
      lastError: '',
      errors: [],
      onboarded: false,
      paths,
      config
    }),
    getHub: () => ({ url: '', port: 0, host: HUB_HOST, state: 'unavailable', healthy: false, binary: null }),
    getConnectConfig: () => null,
    subscribe: () => () => {},
    getLogs: () => [],
    completeOnboarding: () => ({
      ok: false,
      onboarded: false,
      error: 'runtime-unavailable',
      errors: ['runtime-unavailable'],
      config
    }),
    stop: () => {}
  }
}

/**
 * True unless onboarding is explicitly bypassed (`--no-onboarding`,
 * `TURTLE_ONBOARDING=off`) or running under the QML test runner.
 */
export function onboardingEnabled(runtime, opts = {}) {
  const args = Array.isArray(opts.launchArgs) ? opts.launchArgs : []
  if (args.indexOf('--no-onboarding') !== -1) return false
  if (opts.qmlTestRunner) return false
  if (hasMethod(runtime, 'getRuntimeEnv')) {
    let value = ''
    try {
      value = String(runtime.getRuntimeEnv('TURTLE_ONBOARDING') || '').trim().toLowerCase()
    } catch {
      value = ''
    }
    if (value === 'off' || value === '0' || value === 'false') return false
  }
  return true
}

/**
 * Start the local runtime. Returns a controller synchronously; service
 * state/health/log events arrive through `subscribe(fn)`.
 */
export function bootstrapLocalRuntime(opts = {}) {
  const runtime = opts.runtime || createPlatformRuntime()
  const serviceName = typeof opts.serviceName === 'string' && opts.serviceName ? opts.serviceName : HUB_SERVICE_NAME
  const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString()
  const errors = []

  let capabilities = {
    available: false,
    platform: 'web',
    keychainBackend: 'none',
    notificationsAvailable: false,
    paths: {}
  }
  if (hasMethod(runtime, 'getRuntimeCapabilities')) {
    try {
      const caps = runtime.getRuntimeCapabilities()
      if (caps && typeof caps === 'object') capabilities = caps
    } catch {}
  }
  let paths = capabilities.paths && typeof capabilities.paths === 'object' ? capabilities.paths : null
  if (!paths && hasMethod(runtime, 'getRuntimePaths')) {
    try {
      paths = runtime.getRuntimePaths()
    } catch {
      paths = null
    }
  }
  if (!paths || typeof paths !== 'object') paths = {}
  if (!capabilities.available) return unavailableController(capabilities, paths)

  // Core owner-only directories.
  if (hasMethod(runtime, 'ensureRuntimeDir')) {
    const dirs = [paths.configDir, paths.dataDir, paths.stateDir, paths.runtimeDir, paths.logDir, paths.hubDir]
    for (let i = 0; i < dirs.length; i++) {
      const dir = dirs[i]
      if (!dir) continue
      let ok = false
      try {
        ok = Boolean(runtime.ensureRuntimeDir(dir, RUNTIME_DIR_MODE))
      } catch {
        ok = false
      }
      if (!ok) errors.push(`cannot create directory ${dir}`)
    }
  }

  const loaded = loadClientConfig(runtime, paths)
  if (loaded.error) errors.push(loaded.error)
  let config = loaded.config

  const prepared = prepareHubConfig({ runtime, paths, config })
  for (let i = 0; i < prepared.errors.length; i++) errors.push(prepared.errors[i])

  const hubUrl = `http://${HUB_HOST}:${prepared.port}`
  config = normalizeClientConfig({
    ...config,
    runtime: {
      ...config.runtime,
      hubUrl,
      port: prepared.port,
      hubDir: typeof paths.hubDir === 'string' ? paths.hubDir : '',
      hubConfigFile: typeof paths.hubConfigFile === 'string' ? paths.hubConfigFile : '',
      adminKeyCredentialRef: ADMIN_KEY_CREDENTIAL_REF
    }
  })

  const serialized = serializeClientConfig(config)
  if (!loaded.existed || loaded.raw !== serialized) {
    if (!saveClientConfig(runtime, paths, config)) errors.push('cannot write client config')
  }

  const launch = ensureLaunchToken(runtime, paths)
  if (!launch.ok) errors.push(launch.error || 'cannot create launch token')

  const binary = resolveRuntimeBinary({ runtime, paths })
  if (!binary) errors.push('runtime binary not found')

  const hub = {
    url: hubUrl,
    port: prepared.port,
    host: HUB_HOST,
    binary,
    state: 'stopped',
    healthy: false
  }
  const listeners = []
  const logs = []
  let signalOff = () => {}
  let hubSpawned = false

  function emit(event) {
    for (let i = 0; i < listeners.length; i++) {
      try {
        listeners[i](event)
      } catch {}
    }
  }

  if (hasMethod(runtime, 'subscribeRuntimeServices')) {
    try {
      const off = runtime.subscribeRuntimeServices({
        onState(name, state) {
          if (name !== serviceName) return
          hub.state = String(state || '')
          emit({ type: 'state', name, state: hub.state })
        },
        onHealth(name, healthy) {
          if (name !== serviceName) return
          hub.healthy = Boolean(healthy)
          emit({ type: 'health', name, healthy: hub.healthy })
        },
        onLog(name, line) {
          if (name !== serviceName) return
          const text = String(line || '')
          logs.push(text)
          if (logs.length > 200) logs.shift()
          emit({ type: 'log', name, line: text })
        }
      })
      signalOff = typeof off === 'function' ? off : () => {}
    } catch {}
  }

  function spawnHub() {
    if (!binary || !launch.token) {
      hub.state = 'failed'
      return false
    }
    const serviceConfig = buildHubServiceConfig({
      binary,
      paths,
      port: hub.port,
      launchToken: launch.token
    })
    let ok = false
    if (hasMethod(runtime, 'spawnService')) {
      try {
        ok = Boolean(runtime.spawnService(serviceName, serviceConfig))
      } catch {
        ok = false
      }
    }
    hubSpawned = ok
    if (!ok) {
      hub.state = 'failed'
      return false
    }
    if (hasMethod(runtime, 'getServiceState')) {
      try {
        const state = String(runtime.getServiceState(serviceName) || '')
        if (state) hub.state = state
      } catch {}
    }
    emit({ type: 'state', name: serviceName, state: hub.state })
    return true
  }

  if (binary && launch.ok) {
    if (!spawnHub()) errors.push('cannot start local hub service')
  }

  function getSnapshot() {
    return {
      available: true,
      platform: capabilities.platform || paths.platform || 'native',
      keychainBackend: capabilities.keychainBackend || (hasMethod(runtime, 'getKeychainBackend') ? runtime.getKeychainBackend() : 'none'),
      notificationsAvailable: Boolean(capabilities.notificationsAvailable),
      state: hub.state,
      healthy: hub.healthy,
      hubUrl: hub.url,
      port: hub.port,
      binary: binary ? binary.program : '',
      binarySource: binary ? binary.source : '',
      lastError: errors.length ? errors[0] : '',
      errors: errors.slice(),
      onboarded: config.onboarded,
      paths,
      config
    }
  }

  function getConnectConfig() {
    if (!prepared.adminKey || !hub.url) return null
    return { url: hub.url, apiKey: prepared.adminKey, profile: 'default' }
  }

  function completeOnboarding(answers = {}, extra = {}) {
    const localErrors = []
    let next = applyOnboardingAnswers(config, answers, {
      now: extra.now || now(),
      pairingTicketRef: extra.pairingTicketRef,
      clearPairingTicket: extra.clearPairingTicket
    })
    const ticket = answers && typeof answers.pairingTicket === 'string' ? answers.pairingTicket.trim() : ''
    let ticketStored = false
    if (ticket) {
      let stored = false
      if (hasMethod(runtime, 'keychainWrite')) {
        try {
          stored = Boolean(runtime.keychainWrite(KEYCHAIN_SERVICE, PAIRING_TICKET_SECRET_NAME, ticket))
        } catch {
          stored = false
        }
      }
      if (stored) {
        ticketStored = true
        next = normalizeClientConfig({ ...next, pairing: { ...next.pairing, ticketRef: PAIRING_TICKET_CREDENTIAL_REF } })
      } else {
        localErrors.push('cannot store pairing ticket in keychain')
      }
    } else if (extra.clearPairingTicket) {
      if (hasMethod(runtime, 'keychainRemove')) {
        try {
          runtime.keychainRemove(KEYCHAIN_SERVICE, PAIRING_TICKET_SECRET_NAME)
        } catch {}
      }
      next = normalizeClientConfig({ ...next, pairing: { ...next.pairing, ticketRef: '' } })
    }
    next = normalizeClientConfig({
      ...next,
      runtime: {
        ...next.runtime,
        hubUrl: hub.url,
        port: hub.port,
        hubDir: typeof paths.hubDir === 'string' ? paths.hubDir : '',
        hubConfigFile: typeof paths.hubConfigFile === 'string' ? paths.hubConfigFile : '',
        adminKeyCredentialRef: ADMIN_KEY_CREDENTIAL_REF
      }
    })
    config = next
    const wrote = writeOnboardingFiles({ runtime, paths, config })
    for (let i = 0; i < wrote.errors.length; i++) localErrors.push(wrote.errors[i])
    if (!saveClientConfig(runtime, paths, config)) localErrors.push('cannot write client config')
    if (!hubSpawned && binary && launch.ok) {
      if (!spawnHub()) localErrors.push('cannot start local hub service')
    }
    let notified = false
    if (capabilities.notificationsAvailable && hasMethod(runtime, 'notify')) {
      try {
        notified = Boolean(runtime.notify('TurtleOS is ready', `Local hub listening at ${hub.url}`))
      } catch {
        notified = false
      }
    }
    const result = {
      ok: localErrors.length === 0,
      onboarded: true,
      config,
      hubUrl: hub.url,
      port: hub.port,
      sourcesFile: wrote.sourcesFile,
      promptFile: wrote.promptFile,
      wroteSources: wrote.wroteSources,
      wrotePrompt: wrote.wrotePrompt,
      ticketStored,
      notified,
      errors: localErrors
    }
    emit({ type: 'onboarding', result })
    return result
  }

  function stop() {
    try {
      signalOff()
    } catch {}
    signalOff = () => {}
    if (hasMethod(runtime, 'stopService')) {
      try {
        runtime.stopService(serviceName)
      } catch {}
    }
    hub.state = 'stopped'
    hub.healthy = false
  }

  const controller = {
    ok: errors.length === 0,
    skipped: false,
    reason: errors.length ? 'partial' : '',
    capabilities,
    paths,
    errors,
    openOnboarding: !config.onboarded,
    config,
    subscribe(fn) {
      if (typeof fn !== 'function') return () => {}
      listeners.push(fn)
      return () => {
        const index = listeners.indexOf(fn)
        if (index !== -1) listeners.splice(index, 1)
      }
    },
    getConfig: () => config,
    getSnapshot,
    getHub: () => ({
      url: hub.url,
      port: hub.port,
      host: hub.host,
      state: hub.state,
      healthy: hub.healthy,
      binary: binary ? { ...binary } : null
    }),
    getConnectConfig,
    getLogs: () => logs.slice(),
    completeOnboarding,
    stop
  }
  return controller
}
