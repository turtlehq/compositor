// Canonical data-driven keymap for Horizon Compositor (ADR-0016).
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { shortcutKey } from './key-chords.js'

const MOD_ORDER = ['Mod', 'Ctrl', 'Alt', 'Shift']

const MOD_ALIASES = {
  mod: 'Mod',
  cmd: 'Mod',
  command: 'Mod',
  meta: 'Mod',
  super: 'Mod',
  ctrl: 'Ctrl',
  control: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  opt: 'Alt',
  shift: 'Shift'
}

const SPECIAL_KEYS = {
  ' ': 'Space',
  space: 'Space',
  arrowleft: 'ArrowLeft',
  left: 'ArrowLeft',
  arrowright: 'ArrowRight',
  right: 'ArrowRight',
  arrowup: 'ArrowUp',
  up: 'ArrowUp',
  arrowdown: 'ArrowDown',
  down: 'ArrowDown',
  escape: 'Escape',
  esc: 'Escape',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  comma: ',',
  period: '.',
  slash: '/',
  backslash: '\\',
  bracketleft: '[',
  bracketright: ']'
}

const PUNCTUATION_KEYS = {
  ',': true,
  '.': true,
  '/': true,
  '\\': true,
  '[': true,
  ']': true,
  ';': true,
  "'": true,
  '-': true,
  '=': true,
  '`': true
}

const DISPLAY_MOD = {
  Mod: '⌘',
  Ctrl: '⌃',
  Alt: '⌥',
  Shift: '⇧'
}

const DISPLAY_KEY = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Space: 'Space',
  Escape: 'Esc',
  Enter: '↵',
  Tab: '⇥'
}

export const DEFAULT_SHORTCUTS = [
  { id: 'tab.prev', label: 'Cycle tabs (prev)', command: 'tab.switch', args: { delta: -1 }, chords: ['Mod+,'] },
  { id: 'tab.next', label: 'Cycle tabs (next)', command: 'tab.switch', args: { delta: 1 }, chords: ['Mod+.'] },
  { id: 'tab.movePrev', label: 'Move tab (left)', command: 'tab.move', args: { delta: -1 }, chords: ['Alt+,'] },
  { id: 'tab.moveNext', label: 'Move tab (right)', command: 'tab.move', args: { delta: 1 }, chords: ['Alt+.'] },
  { id: 'tab.new', label: 'New tab (right)', command: 'tab.new', args: {}, chords: ['Mod+T'] },
  { id: 'tab.reopenClosed', label: 'Reopen closed tab', command: 'tab.reopenClosed', args: {}, chords: ['Mod+Shift+T', 'Alt+Shift+X'] },
  { id: 'commandPalette.toggle', label: 'Command palette', command: 'commandPalette.toggle', args: {}, chords: ['Mod+Space'] },
  { id: 'problems.toggle', label: 'Toggle problems', command: 'problems.toggle', args: {}, chords: ['Mod+Shift+M'] },
  { id: 'settings.open', label: 'Settings', command: 'settings.open', args: {}, chords: ['Mod+Shift+,'] },
  { id: 'tab.togglePin', label: 'Pin / unpin tab', command: 'tab.togglePin', args: {}, chords: ['Mod+P', 'Alt+Shift+P'] },
  { id: 'pin.toggle', label: 'Pin dialog', command: 'pin.toggle', args: {}, chords: ['Mod+/', 'Alt+/'] },
  { id: 'tab.toggleFullscreen', label: 'View fullscreen', command: 'tab.toggleFullscreen', args: {}, chords: ['Mod+F'] },
  { id: 'pane.toggleFullscreen', label: 'Pane / group fullscreen', command: 'pane.toggleFullscreen', args: {}, chords: ['Alt+Shift+F', 'Mod+Shift+F'] },
  { id: 'shell.toggleZoom', label: 'UI zoom', command: 'shell.toggleZoom', args: {}, chords: ['Mod+Ctrl+Shift+F'] },
  { id: 'pane.focusLeft', label: 'Activate pane (left)', command: 'pane.focusDirection', args: { direction: 'left' }, chords: ['Mod+ArrowLeft'] },
  { id: 'pane.focusRight', label: 'Activate pane (right)', command: 'pane.focusDirection', args: { direction: 'right' }, chords: ['Mod+ArrowRight'] },
  { id: 'pane.focusUp', label: 'Activate pane (up)', command: 'pane.focusDirection', args: { direction: 'up' }, chords: ['Mod+ArrowUp'] },
  { id: 'pane.focusDown', label: 'Activate pane (down)', command: 'pane.focusDirection', args: { direction: 'down' }, chords: ['Mod+ArrowDown'] },
  { id: 'pane.toggleGroup', label: 'Group pane', command: 'pane.toggleGroup', args: {}, chords: ['Mod+G'] },
  { id: 'pane.ungroupPane', label: 'Ungroup pane', command: 'pane.ungroupPane', args: {}, chords: ['Mod+Shift+G'] },
  { id: 'pane.leaveGroup', label: 'Leave pane group', command: 'pane.leaveGroup', args: {}, chords: ['Mod+Alt+G'] },
  { id: 'workspace.prev', label: 'Switch workspace (prev)', command: 'workspace.switch', args: { delta: -1 }, chords: ['Mod+Alt+ArrowLeft'] },
  { id: 'workspace.next', label: 'Switch workspace (next)', command: 'workspace.switch', args: { delta: 1 }, chords: ['Mod+Alt+ArrowRight'] },
  { id: 'lens.prev', label: 'Previous lens', command: 'lens.step', args: { delta: -1 }, chords: ['Mod+Alt+ArrowUp'] },
  { id: 'lens.next', label: 'Next lens', command: 'lens.step', args: { delta: 1 }, chords: ['Mod+Alt+ArrowDown'] },
  { id: 'tab.close', label: 'Close tab', command: 'tab.close', args: {}, chords: ['Alt+X'] },
  { id: 'pane.close', label: 'Close pane', command: 'pane.close', args: {}, chords: ['Mod+W', 'Ctrl+Alt+Shift+X'] },
  { id: 'sidebar.toggleBoth', label: 'Toggle sidebars', command: 'sidebar.toggle', args: { side: 'both' }, chords: ['Mod+\\'] },
  { id: 'sidebar.toggleLeft', label: 'Toggle left sidebar', command: 'sidebar.toggle', args: { side: 'left' }, chords: ['Mod+['] },
  { id: 'sidebar.toggleRight', label: 'Toggle right sidebar', command: 'sidebar.toggle', args: { side: 'right' }, chords: ['Mod+]'] }
]

const DEFAULT_BY_ID = Object.create(null)
for (let i = 0; i < DEFAULT_SHORTCUTS.length; i++) {
  DEFAULT_BY_ID[DEFAULT_SHORTCUTS[i].id] = DEFAULT_SHORTCUTS[i]
}

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function normalizeKeyToken(rawKey) {
  if (typeof rawKey !== 'string' || rawKey.length === 0) return null
  if (rawKey === ' ') return 'Space'
  const trimmed = rawKey.trim()
  if (trimmed.length === 0) return 'Space'
  const lower = trimmed.toLowerCase()
  if (SPECIAL_KEYS[lower]) return SPECIAL_KEYS[lower]
  if (trimmed.length === 1) {
    if (/^[a-zA-Z]$/.test(trimmed)) return trimmed.toUpperCase()
    if (/^[0-9]$/.test(trimmed)) return trimmed
    if (PUNCTUATION_KEYS[trimmed]) return trimmed
    return null
  }
  return null
}

function buildChord(modSet, keyToken) {
  const key = normalizeKeyToken(keyToken)
  if (!key) return null
  const ordered = []
  for (let i = 0; i < MOD_ORDER.length; i++) {
    const m = MOD_ORDER[i]
    if (modSet[m]) ordered.push(m)
  }
  if (ordered.length === 0) return null
  ordered.push(key)
  return ordered.join('+')
}

export function normalizeChord(input) {
  if (typeof input === 'string') {
    if (input.length === 0) return null
    let raw = input
    // Handle trailing literal space (e.g. "Mod+ ").
    let trailingSpace = false
    if (raw.endsWith('+ ')) {
      trailingSpace = true
      raw = raw.slice(0, raw.length - 1)
    }
    const parts = raw.split('+')
    const modSet = Object.create(null)
    let keyToken = trailingSpace ? ' ' : null
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i].trim()
      if (!part) continue
      const lower = part.toLowerCase()
      const mod = MOD_ALIASES[lower]
      if (mod && (i < parts.length - 1 || trailingSpace)) {
        modSet[mod] = true
      } else if (MOD_ALIASES[lower] && keyToken === null && !trailingSpace) {
        // Modifier-only chord is invalid.
        return null
      } else {
        if (keyToken !== null) return null
        keyToken = part
      }
    }
    if (keyToken === null) return null
    return buildChord(modSet, keyToken)
  }
  if (isPlainObject(input) && typeof input.modifier === 'string' && typeof input.key === 'string') {
    const modParts = input.modifier.split('+')
    const modSet = Object.create(null)
    for (let i = 0; i < modParts.length; i++) {
      const m = MOD_ALIASES[modParts[i].trim().toLowerCase()]
      if (!m) return null
      modSet[m] = true
    }
    return buildChord(modSet, input.key)
  }
  return null
}

export function eventToChord(ev) {
  if (!ev) return null
  const k = shortcutKey(ev)
  if (typeof k !== 'string' || k.length === 0) return null
  const modSet = Object.create(null)
  const meta = Boolean(ev.metaKey)
  const ctrl = Boolean(ev.ctrlKey)
  const alt = Boolean(ev.altKey)
  const shift = Boolean(ev.shiftKey)
  if (meta && ctrl) {
    modSet.Mod = true
    modSet.Ctrl = true
  } else if (meta) {
    modSet.Mod = true
  } else if (ctrl) {
    if (alt && shift && k.toLowerCase() === 'x') {
      modSet.Ctrl = true
    } else {
      modSet.Mod = true
    }
  }
  if (alt) modSet.Alt = true
  if (shift) modSet.Shift = true
  return buildChord(modSet, k)
}

export function formatChordDisplay(chord) {
  const norm = normalizeChord(chord)
  if (!norm) return ''
  let raw = norm
  const parts = raw.split('+')
  const key = parts[parts.length - 1]
  let prefix = ''
  for (let i = 0; i < parts.length - 1; i++) {
    prefix += DISPLAY_MOD[parts[i]] || parts[i]
  }
  return prefix + (DISPLAY_KEY[key] || key)
}

export function isKnownShortcutId(id) {
  return typeof id === 'string' && Boolean(DEFAULT_BY_ID[id])
}

function normalizeOverrideValue(value) {
  if (value === null) return { ok: true, kind: 'reset', chords: null }
  if (value === '') return { ok: true, kind: 'unbind', value: '', chords: [] }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return { ok: false, message: 'shortcut override array must not be empty' }
    }
    const norm = []
    for (let i = 0; i < value.length; i++) {
      const c = normalizeChord(value[i])
      if (!c) return { ok: false, message: `invalid shortcut chord: ${String(value[i])}` }
      if (norm.indexOf(c) === -1) norm.push(c)
    }
    return { ok: true, kind: 'set', value: norm, chords: norm }
  }
  const single = normalizeChord(value)
  if (!single) {
    return { ok: false, message: `invalid shortcut chord: ${String(value)}` }
  }
  return { ok: true, kind: 'set', value: single, chords: [single] }
}

export function validateShortcutOverrides(overrides) {
  if (!isPlainObject(overrides)) {
    return {
      ok: false,
      error: 'shortcutOverrides must be an object',
      errors: [{ path: 'shortcutOverrides', message: 'shortcutOverrides must be an object' }]
    }
  }
  const errors = []
  const normalized = {}
  const effectiveChords = Object.create(null)
  for (let i = 0; i < DEFAULT_SHORTCUTS.length; i++) {
    const def = DEFAULT_SHORTCUTS[i]
    effectiveChords[def.id] = def.chords.slice()
  }

  const keys = Object.keys(overrides)
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i]
    if (!isKnownShortcutId(id)) {
      errors.push({
        path: `shortcutOverrides.${id}`,
        message: `unknown shortcut id "${id}"`
      })
      continue
    }
    const parsed = normalizeOverrideValue(overrides[id])
    if (!parsed.ok) {
      errors.push({
        path: `shortcutOverrides.${id}`,
        message: `shortcutOverrides.${id}: ${parsed.message}`
      })
      continue
    }
    if (parsed.kind === 'reset') {
      effectiveChords[id] = DEFAULT_BY_ID[id].chords.slice()
    } else if (parsed.kind === 'unbind') {
      normalized[id] = ''
      effectiveChords[id] = []
    } else {
      normalized[id] = parsed.value
      effectiveChords[id] = parsed.chords.slice()
    }
  }

  if (errors.length > 0) {
    return { ok: false, error: errors[0].message, errors }
  }

  // Detect chord collisions across distinct shortcut IDs.
  const ownerByChord = Object.create(null)
  for (let i = 0; i < DEFAULT_SHORTCUTS.length; i++) {
    const id = DEFAULT_SHORTCUTS[i].id
    const chords = effectiveChords[id]
    for (let j = 0; j < chords.length; j++) {
      const chord = chords[j]
      const prevOwner = ownerByChord[chord]
      if (prevOwner && prevOwner !== id) {
        errors.push({
          path: `shortcutOverrides.${id}`,
          message: `shortcut chord "${chord}" conflicts between "${prevOwner}" and "${id}"`
        })
      } else {
        ownerByChord[chord] = id
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, error: errors[0].message, errors }
  }
  return { ok: true, normalized }
}

export function resolveKeymap(shortcutOverrides = {}) {
  const safeOverrides = isPlainObject(shortcutOverrides) ? shortcutOverrides : {}
  const entries = []
  const byChord = Object.create(null)
  const byId = Object.create(null)
  const conflicts = []

  for (let i = 0; i < DEFAULT_SHORTCUTS.length; i++) {
    const def = DEFAULT_SHORTCUTS[i]
    let chords = def.chords.slice()
    let overridden = false
    if (Object.prototype.hasOwnProperty.call(safeOverrides, def.id)) {
      const parsed = normalizeOverrideValue(safeOverrides[def.id])
      if (parsed.ok && parsed.kind !== 'reset') {
        chords = parsed.chords.slice()
        overridden = true
      }
    }
    const displayParts = []
    for (let j = 0; j < chords.length; j++) {
      displayParts.push(formatChordDisplay(chords[j]))
    }
    const entry = {
      id: def.id,
      label: def.label,
      command: def.command,
      args: def.args ? { ...def.args } : {},
      chords,
      defaultChords: def.chords.slice(),
      display: displayParts.join('  '),
      overridden
    }
    entries.push(entry)
    byId[entry.id] = entry
    for (let j = 0; j < chords.length; j++) {
      const c = chords[j]
      if (byChord[c] && byChord[c].id !== entry.id) {
        conflicts.push({ chord: c, first: byChord[c].id, second: entry.id })
      } else {
        byChord[c] = entry
      }
    }
  }

  return { entries, byChord, byId, conflicts }
}
