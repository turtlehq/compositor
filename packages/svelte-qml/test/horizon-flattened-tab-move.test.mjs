import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildFlattenedTabSlots,
  flattenedEdgeSlot,
  moveTabInFlattenedOrder,
  nextFlattenedSlot,
  transferViewToLayoutEdge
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

test('nextFlattenedSlot walks panes and returns null at the workspace edge', () => {
  const config = {
    root: {
      direction: 'horizontal',
      splitPoints: [0.5],
      views: [
        { id: 'p-main', tabs: ['v-a', 'v-b'], activeTabIndex: 1 },
        { id: 'p-side', tabs: ['v-c'], activeTabIndex: 0 }
      ]
    }
  }
  const ctx = {
    scope: 'workspace',
    groupId: null,
    paneId: 'p-main',
    paneConfig: config.root.views[0],
    band: 'chrome'
  }
  const next = nextFlattenedSlot(config, {}, ctx, 1)
  assert.equal(next.tabId, 'v-c')
  assert.equal(next.paneId, 'p-side')
  const edgeCtx = {
    scope: 'workspace',
    groupId: null,
    paneId: 'p-side',
    paneConfig: config.root.views[1],
    band: 'body'
  }
  assert.equal(nextFlattenedSlot(config, {}, edgeCtx, 1), null)
  assert.equal(flattenedEdgeSlot(config, {}, 'first').tabId, 'v-a')
  assert.equal(flattenedEdgeSlot(config, {}, 'last').tabId, 'v-c')
})

test('transferViewToLayoutEdge moves a leaf onto the next workspace edge pane', () => {
  const src = { root: { id: 'p-src', tabs: ['v-keep', 'v-move'], activeTabIndex: 1 } }
  const dest = { root: { id: 'p-dst', tabs: ['v-dst'], activeTabIndex: 0 } }
  const result = transferViewToLayoutEdge(src, dest, {}, 'v-move', 'first')
  assert.ok(result)
  assert.equal(result.src.root.tabs.join(','), 'v-keep')
  assert.equal(result.dest.root.tabs.join(','), 'v-move,v-dst')
  assert.equal(result.dest.root.activeTabIndex, 0)
})