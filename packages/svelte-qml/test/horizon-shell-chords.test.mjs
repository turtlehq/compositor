import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { handleShellWindowKeyDown } from '../../../apps/compositor/src/controllers/shell-window-chords.js'
import {
  DEFAULT_SHORTCUTS,
  eventToChord,
  formatChordDisplay,
  normalizeChord,
  resolveKeymap,
  validateShortcutOverrides
} from '../../../apps/compositor/src/model/keymap.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const settingsSrc = readFileSync(
  join(root, 'apps/compositor/src/components/SettingsDialog.svelte'),
  'utf8',
)

test('DEFAULT_SHORTCUTS lists TRL-51 chords and SettingsDialog reads resolveKeymap', () => {
  const labels = DEFAULT_SHORTCUTS.map((s) => s.label)
  assert.ok(labels.some((l) => /Command palette/.test(l)))
  assert.ok(labels.some((l) => /New tab \(right\)/.test(l)))
  assert.ok(labels.some((l) => /Reopen closed tab/.test(l)))
  assert.ok(labels.some((l) => /Toggle sidebars/.test(l)))
  assert.match(settingsSrc, /resolveKeymap/)
})

test('normalizeChord, eventToChord, and formatChordDisplay handle aliases and legacy objects', () => {
  assert.equal(normalizeChord('cmd+shift+t'), 'Mod+Shift+T')
  assert.equal(normalizeChord('option+ '), 'Alt+Space')
  assert.equal(normalizeChord({ modifier: 'alt', key: ' ' }), 'Alt+Space')
  assert.equal(normalizeChord('Mod+\\'), 'Mod+\\')
  assert.equal(normalizeChord('shift'), null)
  assert.equal(normalizeChord('x'), null)

  assert.equal(eventToChord({ metaKey: true, altKey: false, ctrlKey: false, shiftKey: false, key: ' ' }), 'Mod+Space')
  assert.equal(eventToChord({ metaKey: true, altKey: false, ctrlKey: false, shiftKey: true, key: 't' }), 'Mod+Shift+T')
  assert.equal(eventToChord({ metaKey: false, altKey: true, ctrlKey: true, shiftKey: true, key: 'x' }), 'Ctrl+Alt+Shift+X')
  assert.equal(eventToChord({ metaKey: true, altKey: false, ctrlKey: true, shiftKey: true, key: 'f' }), 'Mod+Ctrl+Shift+F')

  assert.equal(formatChordDisplay('Mod+Shift+,'), '⌘⇧,')
  assert.equal(formatChordDisplay('Alt+ArrowLeft'), '⌥←')
  assert.equal(formatChordDisplay('Mod+Space'), '⌘Space')
})

test('validateShortcutOverrides accepts remaps/unbinds/resets and rejects unknowns & conflicts', () => {
  const ok = validateShortcutOverrides({
    'commandPalette.toggle': 'cmd+k',
    'tab.new': { modifier: 'mod', key: 'n' },
    'tab.close': '',
    'pin.toggle': null
  })
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.normalized, {
    'commandPalette.toggle': 'Mod+K',
    'tab.new': 'Mod+N',
    'tab.close': ''
  })

  const swap = validateShortcutOverrides({
    'pane.toggleGroup': '',
    'commandPalette.toggle': 'Mod+G'
  })
  assert.equal(swap.ok, true)

  const conflict = validateShortcutOverrides({ 'commandPalette.toggle': 'Mod+G' })
  assert.equal(conflict.ok, false)
  assert.match(conflict.error, /conflicts/)

  const unknown = validateShortcutOverrides({ 'does.not.exist': 'Mod+J' })
  assert.equal(unknown.ok, false)
  assert.match(unknown.error, /unknown shortcut id/)

  const badChord = validateShortcutOverrides({ 'commandPalette.toggle': 'justK' })
  assert.equal(badChord.ok, false)
})

test('handleShellWindowKeyDown opens command palette on mod+Space', () => {
  let open = false
  const consumed = handleShellWindowKeyDown(
    { metaKey: true, altKey: false, ctrlKey: false, key: ' ', preventDefault() {} },
    {
      commandPaletteOpen: false,
      setCommandPaletteOpen: (v) => {
        open = v
      },
      pendingPaneClose: false,
    },
  )
  assert.equal(consumed, true)
  assert.equal(open, true)
})

test('handleShellWindowKeyDown honors shortcutOverrides via runCommand and fallback', () => {
  const dispatched = []
  const overrides = { 'commandPalette.toggle': 'Mod+K' }

  const oldChord = handleShellWindowKeyDown(
    { metaKey: true, altKey: false, ctrlKey: false, shiftKey: false, key: ' ', preventDefault() {} },
    {
      pendingPaneClose: false,
      shortcutOverrides: overrides,
      runCommand: (cmd, args, opts) => dispatched.push({ cmd, args, opts })
    }
  )
  assert.equal(oldChord, false)
  assert.equal(dispatched.length, 0)

  const newChord = handleShellWindowKeyDown(
    { metaKey: true, altKey: false, ctrlKey: false, shiftKey: false, key: 'k', preventDefault() {} },
    {
      pendingPaneClose: false,
      shortcutOverrides: overrides,
      runCommand: (cmd, args, opts) => dispatched.push({ cmd, args, opts })
    }
  )
  assert.equal(newChord, true)
  assert.deepEqual(dispatched, [
    { cmd: 'commandPalette.toggle', args: {}, opts: { origin: 'keyboard', actor: 'user' } }
  ])

  // Mod+Shift+T now fires tab.reopenClosed (previously shadowed by Mod+T).
  const reopen = handleShellWindowKeyDown(
    { metaKey: true, altKey: false, ctrlKey: false, shiftKey: true, key: 'T', preventDefault() {} },
    {
      pendingPaneClose: false,
      runCommand: (cmd, args, opts) => dispatched.push({ cmd, args, opts })
    }
  )
  assert.equal(reopen, true)
  assert.equal(dispatched[1].cmd, 'tab.reopenClosed')

  // Fallback mode honors overrides too.
  let open = false
  const fallback = handleShellWindowKeyDown(
    { metaKey: true, altKey: false, ctrlKey: false, shiftKey: false, key: 'k', preventDefault() {} },
    {
      pendingPaneClose: false,
      shortcutOverrides: overrides,
      commandPaletteOpen: false,
      setCommandPaletteOpen: (v) => { open = v }
    }
  )
  assert.equal(fallback, true)
  assert.equal(open, true)
})

test('every default chord in DEFAULT_SHORTCUTS dispatches its expected command', () => {
  const map = resolveKeymap({})
  assert.equal(map.conflicts.length, 0)
  for (const def of DEFAULT_SHORTCUTS) {
    for (const chord of def.chords) {
      const parts = chord.split('+')
      const key = parts[parts.length - 1]
      const ev = {
        metaKey: parts.includes('Mod'),
        ctrlKey: parts.includes('Ctrl'),
        altKey: parts.includes('Alt'),
        shiftKey: parts.includes('Shift'),
        key: key === 'Space' ? ' ' : key,
        preventDefault() {}
      }
      let got = null
      const ok = handleShellWindowKeyDown(ev, {
        pendingPaneClose: false,
        runCommand: (cmd, args) => { got = { cmd, args } }
      })
      assert.equal(ok, true, `${def.id} (${chord}) not consumed`)
      assert.equal(got.cmd, def.command, `${def.id} (${chord}) dispatched wrong command`)
      assert.deepEqual(got.args, def.args, `${def.id} (${chord}) dispatched wrong args`)
    }
  }
})
