import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyMentionSelection,
  extractMentionTrigger,
  stepSelectionIndex
} from '../src/ui/entity/mention-helpers.js'
import { createHorizonEntityResolver } from '../../../apps/compositor/src/model/entity-resolver.js'

test('extractMentionTrigger detects valid @ tokens and ignores emails or trailing whitespace', () => {
  assert.deepEqual(extractMentionTrigger('@'), { active: true, start: 0, end: 1, query: '' })
  assert.deepEqual(extractMentionTrigger('@Hor'), { active: true, start: 0, end: 4, query: 'Hor' })
  assert.deepEqual(extractMentionTrigger('check @road'), { active: true, start: 6, end: 11, query: 'road' })
  assert.deepEqual(extractMentionTrigger('mail user@example.com'), { active: false })
  assert.deepEqual(extractMentionTrigger('check @road done'), { active: false })
  assert.deepEqual(extractMentionTrigger('plain text'), { active: false })
  assert.deepEqual(extractMentionTrigger(''), { active: false })
})

test('applyMentionSelection replaces active trigger cleanly with markdown entity mention', () => {
  const trigger = extractMentionTrigger('check @Hor')
  const out = applyMentionSelection('check @Hor', trigger, {
    uri: 'trellis://entity/horizon-roadmap',
    title: 'Horizon Roadmap'
  })
  assert.equal(out, 'check @[Horizon Roadmap](trellis://entity/horizon-roadmap) ')

  assert.equal(applyMentionSelection('no trigger', { active: false }, { uri: 'file://a' }), 'no trigger')
})

test('stepSelectionIndex wraps forward and backward and handles empty lists', () => {
  assert.equal(stepSelectionIndex(0, 1, 3), 1)
  assert.equal(stepSelectionIndex(2, 1, 3), 0)
  assert.equal(stepSelectionIndex(0, -1, 3), 2)
  assert.equal(stepSelectionIndex(1, -1, 3), 0)
  assert.equal(stepSelectionIndex(2, 1, 0), 0)
  assert.equal(stepSelectionIndex(0, -1, -1), 0)
})

test('shared resolver answers both mention (@) and location-bar queries consistently', () => {
  const resolver = createHorizonEntityResolver({
    getSnapshot: () => ({
      desks: [{ root: { id: 'p-1', tabs: ['v-main'], activeTabIndex: 0 } }],
      deskNames: ['Main'],
      viewTitles: { 'v-main': 'Editor' },
      viewIcons: { 'v-main': 'code' },
      viewUris: {}
    }),
    listCommands: () => [{ id: 'desk.applyRecipe', title: 'Apply desk recipe', summary: 'Preset' }]
  })

  const mentionRes = resolver.resolve('@Horizon', { surface: 'mention', limit: 8 })
  assert.ok(mentionRes.items.some((r) => r.uri === 'trellis://entity/horizon-roadmap'))

  const locRes = resolver.resolve('Horizon', { surface: 'location-bar', limit: 8 })
  assert.ok(locRes.items.some((r) => r.uri === 'trellis://entity/horizon-roadmap'))
  assert.equal(mentionRes.items[0].uri, locRes.items[0].uri)
})
