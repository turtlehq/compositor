import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_RAIL_LENSES,
  canRemoveLens,
  moveRailLens,
  normalizeRailLenses,
  removeRailLens,
  reorderRailLenses
} from '../../../apps/compositor/src/model/lenses.js'

test('rail lenses: reorder and move preserve items and clamp bounds', () => {
  const base = DEFAULT_RAIL_LENSES.map((l) => ({ ...l }))
  const moved = reorderRailLenses(base, 'calendar', 0)
  assert.equal(moved[0].id, 'calendar')
  assert.equal(moved.length, base.length)

  const clamped = reorderRailLenses(base, 'agent', 999)
  assert.equal(clamped[clamped.length - 1].id, 'agent')

  const stepped = moveRailLens(base, 'inbox', -1)
  assert.deepEqual(stepped.slice(0, 3).map((l) => l.id), ['agent', 'inbox', 'workbench'])
})

test('rail lenses: removal protects workbench and picks neighbor active lens', () => {
  const base = DEFAULT_RAIL_LENSES.map((l) => ({ ...l }))
  assert.equal(canRemoveLens(base, 'workbench'), false)
  assert.equal(canRemoveLens(base, 'inbox'), true)

  const refused = removeRailLens(base, 'workbench', 'workbench')
  assert.equal(refused.removed, false)
  assert.equal(refused.lenses.length, base.length)

  const res = removeRailLens(base, 'inbox', 'inbox')
  assert.equal(res.removed, true)
  assert.equal(res.lenses.some((l) => l.id === 'inbox'), false)
  assert.equal(res.nextActiveId, 'calendar')
})

test('rail lenses: normalize deduplicates and restores workbench', () => {
  assert.equal(normalizeRailLenses(null).length, DEFAULT_RAIL_LENSES.length)
  assert.equal(normalizeRailLenses([]).length, DEFAULT_RAIL_LENSES.length)
  const norm = normalizeRailLenses([
    { id: 'notes', label: 'Notes', icon: 'file' },
    { id: 'notes', label: 'Dup', icon: 'file' },
    { id: 'custom-1', label: 'Custom', icon: 'search', custom: true }
  ])
  assert.deepEqual(norm.map((l) => l.id), ['workbench', 'notes', 'custom-1'])
  assert.equal(norm[2].custom, true)
})
