import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildFlattenedTabSlots,
  moveTabInFlattenedOrder
} from '../../../apps/compositor/src/layout/flattened-tab-order.js'

test('buildFlattenedTabSlots expands group tabs into inner leaf slots', () => {
  const config = { root: { id: 'p-main', tabs: ['v-a', 'g-1'], activeTabIndex: 0 } }
  const groupLayouts = {
    'g-1': { root: { id: 'gp-in', tabs: ['deep-a', 'deep-b'], activeTabIndex: 0 } }
  }
  const slots = buildFlattenedTabSlots(config, groupLayouts)
  assert.deepEqual(
    slots.map((s) => `${s.scope}:${s.tabId}`),
    ['workspace:v-a', 'group:deep-a', 'group:deep-b']
  )
})

test('moveTabInFlattenedOrder moves outer leaf into nested pane strip', () => {
  const config = { root: { id: 'p-main', tabs: ['v-a', 'g-1'], activeTabIndex: 0 } }
  const groupLayouts = {
    'g-1': { root: { id: 'gp-in', tabs: ['deep-a'], activeTabIndex: 0 } }
  }
  const ctx = {
    scope: 'workspace',
    groupId: null,
    paneId: 'p-main',
    paneConfig: config.root,
    band: 'chrome'
  }
  const result = moveTabInFlattenedOrder(config, groupLayouts, ctx, 1)
  assert.ok(result)
  assert.equal(result.config.root.tabs.join(','), 'g-1')
  const inner = result.groupLayouts['g-1'].root
  assert.equal(inner.tabs.join(','), 'deep-a,v-a')
  assert.equal(result.focus.tabId, 'v-a')
  assert.equal(result.focus.scope, 'group')
})