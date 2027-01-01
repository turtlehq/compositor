// Schema-driven settings JSON snapshot and atomic validation helpers for Horizon.
// Derives validation rules from SETTINGS_SCHEMA (without modifying settings-schema.js)
// plus Horizon extra keys and legacy/canonical aliases.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { SETTINGS_SCHEMA } from './settings-schema.js'
import { CURVE_ALIASES, CURVE_DEFAULTS } from '../motion/formula-sheet.js'
import { validateShortcutOverrides } from '../model/keymap.js'

const WALLPAPERS = ['black', 'mountain', 'turtle', 'vignette', 'osaka', 'system']
const THEME_PRESETS = ['turtle', 'system', 'darkmatter']
const RAIL_POSITIONS = ['left', 'bottom', 'right']

const EXTRA_SCHEMA = [
  { key: 'wallpaperId', type: 'select', default: 'black', options: WALLPAPERS },
  { key: 'railPosition', type: 'select', default: 'left', options: RAIL_POSITIONS },
  { key: 'mirrorSidebarsWithRail', type: 'boolean', default: true },
  { key: 'cssVars', type: 'cssVars', default: {} }
]

const SCHEMA_BY_KEY = Object.create(null)
const EXTRA_SYNC_KEYS = [
  'hideTabBar',
  'hideToolbar',
  'hideStats',
  'themePresetId',
  'wallpaperId',
  'cssVars',
  'shortcutOverrides',
  'tabGeometryMs',
  'tabCurve',
  'slideCurve',
  'hoverMs',
  'toolbarH',
  'railPosition',
  'mirrorSidebarsWithRail',
  'leftSidebarWidth',
  'rightSidebarWidth',
  'dimOtherPanes',
  'dimHoverOpacity',
  'highlightFocusedPane',
  'clockPosition',
  'showTopBarLogo',
  'workspaceBarStyle',
  'workspaceDotShape',
  'workspaceDotSize',
  'workspaceDotGap'
]

for (let i = 0; i < SETTINGS_SCHEMA.length; i++) {
  const entry = SETTINGS_SCHEMA[i]
  if (entry.type === 'action') continue
  SCHEMA_BY_KEY[entry.key] = entry
}
for (let i = 0; i < EXTRA_SCHEMA.length; i++) {
  const entry = EXTRA_SCHEMA[i]
  SCHEMA_BY_KEY[entry.key] = entry
}

// Map top-level aliases onto their canonical internal field name in `next`.
const ALIAS_TO_TARGET = {
  material: 'material',
  surfaceMaterial: 'material',
  motion: 'motionTier',
  motionTier: 'motionTier',
  workspaceName: 'workspaceName',
  workspaceIcon: 'workspaceIcon'
}

const KNOWN_TOP_KEYS = Object.create(null)
for (const k of Object.keys(SCHEMA_BY_KEY)) KNOWN_TOP_KEYS[k] = true
for (const k of Object.keys(ALIAS_TO_TARGET)) KNOWN_TOP_KEYS[k] = true
KNOWN_TOP_KEYS.workspace = true

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function validateCssVars(vars) {
  if (!isPlainObject(vars)) {
    return { ok: false, message: 'cssVars must be an object' }
  }
  const out = {}
  const keys = Object.keys(vars)
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    const value = vars[key]
    if (!/^--[a-zA-Z0-9_-]+$/.test(key)) {
      return { ok: false, message: 'cssVars keys must be CSS custom properties starting with "--"' }
    }
    if (typeof value !== 'string' && typeof value !== 'number') {
      return { ok: false, message: 'cssVars values must be strings or numbers' }
    }
    const text = String(value).trim()
    if (!text || text.length > 160) {
      return { ok: false, message: 'cssVars values must be non-empty and under 160 characters' }
    }
    out[key] = text
  }
  return { ok: true, value: out }
}

function validateCurveOption(key, value, options) {
  if (typeof value !== 'string') {
    return { ok: false, message: `${key} must be one of ${options.map((o) => `"${o}"`).join(', ')}` }
  }
  const aliased = CURVE_ALIASES[value] ?? value
  if (options.indexOf(aliased) !== -1 && (CURVE_DEFAULTS[aliased] || options.indexOf(aliased) !== -1)) {
    return { ok: true, value: aliased }
  }
  return { ok: false, message: `${key} must be one of ${options.map((o) => `"${o}"`).join(', ')}` }
}

function formatOptions(options) {
  if (options.length === 2) return `"${options[0]}" or "${options[1]}"`
  if (options.length === 3) return `"${options[0]}", "${options[1]}", or "${options[2]}"`
  return options.map((o) => `"${o}"`).join(', ')
}

function validateSchemaEntry(key, entry, value, iconChoices) {
  if (key === 'workspaceIcon') {
    if (typeof value !== 'string' || (Array.isArray(iconChoices) && iconChoices.length > 0 && iconChoices.indexOf(value) === -1)) {
      return { ok: false, message: 'workspace.icon is not a known icon' }
    }
    return { ok: true, value }
  }
  if (key === 'workspaceName') {
    if (typeof value !== 'string') {
      return { ok: false, message: 'workspace.name must be a string' }
    }
    return { ok: true, value }
  }
  if (key === 'themePresetId') {
    if (THEME_PRESETS.indexOf(value) === -1) {
      return { ok: false, message: 'themePresetId must be "turtle", "system", or "darkmatter"' }
    }
    return { ok: true, value }
  }
  if (key === 'wallpaperId') {
    if (WALLPAPERS.indexOf(value) === -1) {
      return { ok: false, message: 'wallpaperId is not a known wallpaper' }
    }
    return { ok: true, value }
  }
  if (key === 'shortcutOverrides') {
    const res = validateShortcutOverrides(value)
    if (!res.ok) return { ok: false, message: res.error, errors: res.errors }
    return { ok: true, value: { ...res.normalized } }
  }
  if (key === 'cssVars') {
    return validateCssVars(value)
  }
  if (!entry) return { ok: true, value }

  if (entry.type === 'boolean') {
    if (typeof value !== 'boolean') {
      return { ok: false, message: `${key} must be true or false` }
    }
    return { ok: true, value }
  }
  if (entry.type === 'string') {
    if (typeof value !== 'string') {
      return { ok: false, message: `${key} must be a string` }
    }
    return { ok: true, value }
  }
  if (entry.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      const range = entry.min !== undefined && entry.max !== undefined ? ` between ${entry.min} and ${entry.max}` : ''
      return { ok: false, message: `${key} must be a number${range}` }
    }
    if ((entry.min !== undefined && value < entry.min) || (entry.max !== undefined && value > entry.max)) {
      return { ok: false, message: `${key} must be a number between ${entry.min} and ${entry.max}` }
    }
    return { ok: true, value }
  }
  if (entry.type === 'select') {
    const options = Array.isArray(entry.options) ? entry.options : []
    if (key === 'tabCurve' || key === 'slideCurve') {
      return validateCurveOption(key, value, options)
    }
    if (options.indexOf(value) === -1) {
      return { ok: false, message: `${key} must be ${formatOptions(options)}` }
    }
    return { ok: true, value }
  }
  if (entry.type === 'object') {
    if (!isPlainObject(value)) {
      return { ok: false, message: `${key} must be an object` }
    }
    return { ok: true, value: { ...value } }
  }
  return { ok: true, value }
}

export function snapshotSettings(settings = {}) {
  const payload = {
    workspace: {
      name: settings.workspaceName ?? '',
      icon: settings.workspaceIcon ?? 'layers'
    },
    material: settings.material ?? settings.surfaceMaterial ?? 'glass',
    rim: settings.rim ?? 'hairline',
    motion: settings.motionTier ?? settings.motion ?? 'full',
    collapseInactiveTabs: settings.collapseInactiveTabs ?? true,
    hideTabBar: settings.hideTabBar ?? false,
    hideToolbar: settings.hideToolbar ?? false,
    hideStats: settings.hideStats ?? false,
    themePresetId: settings.themePresetId ?? 'turtle',
    wallpaperId: settings.wallpaperId ?? 'black'
  }
  if (settings.collapseAllTabs !== undefined) payload.collapseAllTabs = settings.collapseAllTabs
  if (settings.cssVars !== undefined) payload.cssVars = settings.cssVars
  if (isPlainObject(settings.shortcutOverrides) && Object.keys(settings.shortcutOverrides).length > 0) {
    payload.shortcutOverrides = settings.shortcutOverrides
  }
  return JSON.stringify(payload, null, 2)
}

export function snapshotFullSettings(settings = {}) {
  const out = {}
  for (let i = 0; i < SETTINGS_SCHEMA.length; i++) {
    const entry = SETTINGS_SCHEMA[i]
    if (entry.type === 'action') continue
    if (entry.key === 'surfaceMaterial') {
      out.surfaceMaterial = settings.surfaceMaterial ?? settings.material ?? entry.default
    } else if (entry.key === 'motionTier') {
      out.motionTier = settings.motionTier ?? settings.motion ?? entry.default
    } else if (entry.key === 'shortcutOverrides') {
      out.shortcutOverrides = isPlainObject(settings.shortcutOverrides) ? { ...settings.shortcutOverrides } : {}
    } else {
      out[entry.key] = settings[entry.key] !== undefined ? settings[entry.key] : entry.default
    }
  }
  out.material = settings.material ?? out.surfaceMaterial
  out.wallpaperId = settings.wallpaperId ?? 'black'
  out.railPosition = settings.railPosition ?? 'left'
  out.mirrorSidebarsWithRail = settings.mirrorSidebarsWithRail !== undefined ? Boolean(settings.mirrorSidebarsWithRail) : true
  out.cssVars = isPlainObject(settings.cssVars) ? { ...settings.cssVars } : {}
  return JSON.parse(JSON.stringify(out))
}

/**
 * Validate a settings patch object before returning next settings.
 * Never mutates `current`; returns { ok: false, error, errors } on any problem.
 */
export function applySettingsObject(parsed, current = {}, opts = {}) {
  const iconChoices = opts.iconChoices ?? []
  const strict = Boolean(opts.strict)

  if (!isPlainObject(parsed)) {
    const msg = 'Settings must be a JSON object'
    return { ok: false, error: msg, errors: [{ path: '$', message: msg }] }
  }

  const errors = []
  const next = { ...current }
  const changedKeys = []

  // Preserve validation order of legacy fields so first error matches prior behavior.
  const orderedKeys = Object.keys(parsed)
  const priority = ['material', 'surfaceMaterial', 'rim', 'motion', 'motionTier', 'collapseInactiveTabs', 'collapseAllTabs', 'hideTabBar', 'hideToolbar', 'hideStats', 'themePresetId', 'wallpaperId', 'workspace', 'cssVars', 'shortcutOverrides']
  orderedKeys.sort((a, b) => {
    const ia = priority.indexOf(a)
    const ib = priority.indexOf(b)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return 0
  })

  for (let i = 0; i < orderedKeys.length; i++) {
    const rawKey = orderedKeys[i]
    const value = parsed[rawKey]

    if (!KNOWN_TOP_KEYS[rawKey]) {
      if (strict) {
        errors.push({ path: rawKey, message: `Unknown setting key "${rawKey}"` })
      }
      continue
    }

    if (rawKey === 'workspace') {
      if (!isPlainObject(value)) {
        errors.push({ path: 'workspace', message: 'workspace must be an object' })
        continue
      }
      if (value.name !== undefined) {
        if (typeof value.name !== 'string') {
          errors.push({ path: 'workspace.name', message: 'workspace.name must be a string' })
        } else {
          next.workspaceName = value.name
          if (changedKeys.indexOf('workspaceName') === -1) changedKeys.push('workspaceName')
        }
      }
      if (value.icon !== undefined) {
        if (typeof value.icon !== 'string' || iconChoices.indexOf(value.icon) === -1) {
          errors.push({ path: 'workspace.icon', message: 'workspace.icon is not a known icon' })
        } else {
          next.workspaceIcon = value.icon
          if (changedKeys.indexOf('workspaceIcon') === -1) changedKeys.push('workspaceIcon')
        }
      }
      continue
    }

    const targetKey = ALIAS_TO_TARGET[rawKey] ?? rawKey
    const schemaKey = rawKey === 'material' ? 'surfaceMaterial' : rawKey === 'motion' ? 'motionTier' : rawKey
    const entry = SCHEMA_BY_KEY[schemaKey]
    const check = validateSchemaEntry(schemaKey, entry, value, iconChoices)
    if (!check.ok) {
      let msg = check.message
      if (rawKey === 'material' || rawKey === 'surfaceMaterial') {
        msg = 'material must be "glass" or "solid"'
      } else if (rawKey === 'motion' || rawKey === 'motionTier') {
        msg = 'motion must be "full", "reduced", or "none"'
      }
      errors.push({ path: rawKey, message: msg })
      continue
    }

    next[targetKey] = check.value
    if (changedKeys.indexOf(targetKey) === -1) changedKeys.push(targetKey)
  }

  // Validate present core fields on `current` if omitted from patch (preserves prior contract).
  if (errors.length === 0) {
    if (next.material !== undefined && next.material !== 'glass' && next.material !== 'solid') {
      errors.push({ path: 'material', message: 'material must be "glass" or "solid"' })
    }
    if (next.rim !== undefined && next.rim !== 'lit' && next.rim !== 'hairline') {
      errors.push({ path: 'rim', message: 'rim must be "lit" or "hairline"' })
    }
    if (next.motionTier !== undefined && ['full', 'reduced', 'none'].indexOf(next.motionTier) === -1) {
      errors.push({ path: 'motion', message: 'motion must be "full", "reduced", or "none"' })
    }
    if (next.collapseInactiveTabs !== undefined && typeof next.collapseInactiveTabs !== 'boolean') {
      errors.push({ path: 'collapseInactiveTabs', message: 'collapseInactiveTabs must be true or false' })
    }
  }

  if (errors.length > 0) {
    return { ok: false, error: errors[0].message, errors }
  }
  return { ok: true, next, changedKeys }
}

/**
 * Validate the whole JSON document before returning next settings.
 * Never mutates `current`; returns { ok: false, error, errors } on any problem.
 */
export function applySettingsJson(text, current = {}, iconChoices = [], opts = {}) {
  try {
    const parsed = JSON.parse(text)
    return applySettingsObject(parsed, current, {
      iconChoices,
      strict: Boolean(opts && opts.strict)
    })
  } catch (err) {
    const msg = err?.message ?? String(err)
    return { ok: false, error: msg, errors: [{ path: '$', message: msg }] }
  }
}

export { EXTRA_SYNC_KEYS }
