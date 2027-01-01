import test from 'node:test'
import assert from 'node:assert/strict'
import { createMenuRegistry } from '@turtle/svelte-qml/contributions.js'
import { registerCommandPaletteContributions } from '../../../apps/compositor/src/contributions/command-palette-menu.js'
import {
  PALETTE_COMMAND_IDS,
  STAGE_COMMAND_DESCRIPTORS,
  createStageCommandBus
} from '../../../apps/compositor/src/commands/stage-commands.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

test('command.palette region resolves preset sidebar rows', () => {
  const registry = createMenuRegistry()
  registerCommandPaletteContributions(registry)
  const { items } = registry.resolve('command.palette', {})
  const both = items.find((it) => it && it.paletteKey === 'sidebar-both')
  assert.ok(both)
  assert.equal(both.command, 'sidebar.toggle')
  assert.equal(both.args.side, 'both')
})

test('stage command bus marks palette descriptors', () => {
  const bus = createStageCommandBus({})
  const listed = bus.listCommands().filter((c) => c.palette)
  for (const id of PALETTE_COMMAND_IDS) {
    assert.ok(listed.some((c) => c.id === id), `missing palette flag for ${id}`)
  }
  assert.equal(
    STAGE_COMMAND_DESCRIPTORS.length >= listed.length,
    true
  )
})

test('CommandPalette.svelte does not hardcode RUNNABLE_IDS', () => {
  const src = readFileSync(join(root, 'apps/compositor/src/components/CommandPalette.svelte'), 'utf8')
  assert.equal(src.includes('RUNNABLE_IDS'), false)
})