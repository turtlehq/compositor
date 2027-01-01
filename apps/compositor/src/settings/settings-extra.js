// Persistence + migration helpers for Horizon settings extras shared by QML/web.
import { getStorage } from '#platform'
import { defaultSettings } from './settings-schema.js'
import { sanitizeCssVars } from '../theme/palette.js'

const KEY = 'horizon-settings-extra:v1'
const LEGACY_KEYS = ['horizon-settings-extra', 'horizon:extra-settings']

export function defaultExtraSettings() {
  const d = defaultSettings()
  return {
    dimOtherPanes: d.dimOtherPanes,
    highlightFocusedPane: d.highlightFocusedPane,
    dimHoverOpacity: d.dimHoverOpacity,
    clockPosition: d.clockPosition,
    showTopBarLogo: d.showTopBarLogo,
    showLeftSidebar: d.showLeftSidebar,
    showRightSidebar: d.showRightSidebar,
    leftSidebarWidth: d.leftSidebarWidth,
    rightSidebarWidth: d.rightSidebarWidth,
    railPosition: 'left',
    mirrorSidebarsWithRail: true,
    hideTabBar: d.hideTabBar,
    hideToolbar: d.hideToolbar,
    hideStats: d.hideStats,
    workspaceBarStyle: d.workspaceBarStyle,
    workspaceDotShape: d.workspaceDotShape,
    workspaceDotSize: d.workspaceDotSize,
    workspaceDotGap: d.workspaceDotGap,
    tabGeometryMs: d.tabGeometryMs,
    tabCurve: d.tabCurve,
    slideCurve: d.slideCurve,
    toolbarH: d.toolbarH,
    hoverMs: d.hoverMs,
    themePresetId: d.themePresetId,
    wallpaperId: 'black',
    shortcutFilter: '',
    shortcutOverrides: {},
    cssVars: {}
  }
}

export function normalizeExtraSettings(raw) {
  const base = defaultExtraSettings()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base
  const out = { ...base }
  for (const key of Array.isArray(raw.platformOnly) ? [] : Object.keys(base)) {
    if (raw[key] !== undefined) out[key] = raw[key]
  }
  // Coerce motion numerics/curve from legacy strings safely.
  for (const [key, min, max] of [['tabGeometryMs', 0, 900], ['hoverMs', 0, 300], ['toolbarH', 22, 36], ['leftSidebarWidth', 180, 560], ['rightSidebarWidth', 180, 560]]) {
    const n = Number(out[key])
    out[key] = Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : base[key]
  }
  const curves = ['snappy', 'outExpo', 'easeOutCirc', 'softEaseOut', 'easeOutQuint', 'easeInOutCubic', 'quick']
  const aliases = { tab: 'snappy', easeTab: 'snappy', layout: 'outExpo', easeLayout: 'outExpo', expo: 'outExpo' }
  out.tabCurve = aliases[out.tabCurve] ?? out.tabCurve
  out.slideCurve = aliases[out.slideCurve] ?? out.slideCurve
  if (!curves.includes(out.tabCurve)) out.tabCurve = base.tabCurve
  if (!curves.includes(out.slideCurve)) out.slideCurve = base.slideCurve
  if (!['turtle', 'system', 'darkmatter'].includes(out.themePresetId)) out.themePresetId = base.themePresetId
  if (!['left', 'bottom', 'right'].includes(out.railPosition)) out.railPosition = 'left'
  out.mirrorSidebarsWithRail = out.mirrorSidebarsWithRail !== false
  out.hideTabBar = Boolean(out.hideTabBar)
  out.hideToolbar = Boolean(out.hideToolbar)
  out.hideStats = Boolean(out.hideStats)
  // Legacy/migrated keys rename to canonical schema keys.
  if (raw.clockPosition === undefined && raw.clockPos !== undefined) out.clockPosition = raw.clockPos
  if (raw.showLogo !== undefined && raw.showTopBarLogo === undefined) out.showTopBarLogo = Boolean(raw.showLogo)
  if (raw.barStyle !== undefined && raw.workspaceBarStyle === undefined) out.workspaceBarStyle = raw.barStyle
  if (raw.shortcuts !== undefined && raw.shortcutOverrides === undefined) out.shortcutOverrides = raw.shortcuts
  out.cssVars = sanitizeCssVars(out.cssVars)
  return out
}

export function loadExtraSettings(storage = getStorage()) {
  if (!storage) return defaultExtraSettings()
  for (const key of [KEY, ...LEGACY_KEYS]) {
    try {
      const raw = storage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw)
      const normalized = normalizeExtraSettings(parsed)
      if (key !== KEY) storage.setItem(KEY, JSON.stringify(normalized))
      return normalized
    } catch {
      /* try next legacy key */
    }
  }
  return defaultExtraSettings()
}

export function saveExtraSettings(extra, storage = getStorage()) {
  if (!storage) return
  try {
    storage.setItem(KEY, JSON.stringify(normalizeExtraSettings(extra)))
  } catch {
    /* quota/private mode */
  }
}

export function resetExtraSettings(extra) {
  Object.assign(extra, defaultExtraSettings())
}
