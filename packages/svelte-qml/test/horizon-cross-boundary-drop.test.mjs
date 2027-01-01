import test from 'node:test'
import assert from 'node:assert/strict'
import { computeCrossBoundaryDrop } from '../../../apps/compositor/src/controllers/cross-boundary-drop.js'

function makeSplitOuter() {
  return {
    root: {
      direction: 'horizontal',
      splitPoints: [0.5],
      views: [
        { id: 'p-left', tabs: ['v-a', 'g-1'], activeTabIndex: 1 },
        { id: 'p-right', tabs: ['v-b'], activeTabIndex: 0 }
      ]
    }
  }
}

test('computeCrossBoundaryDrop reorders tabs within the same nested group pane', () => {
  const config = makeSplitOuter()
  const groupLayouts = {
    'g-1': {
      root: { id: 'gp-1', tabs: ['gv-1', 'gv-2', 'gv-3'], activeTabIndex: 0 }
    }
  }

  // Forward reorder: move gv-1 past gv-2 (rawInsert=2 → adjusted insertAt=1)
  const forward = computeCrossBoundaryDrop(
    {
      tabIds: ['gv-1'],
      activeTabId: 'gv-1',
      sourceKind: 'group',
      targetKind: 'group',
      sourceGroupId: 'g-1',
      targetGroupId: 'g-1',
      sourcePaneId: 'gp-1',
      targetPaneId: 'gp-1',
      hoverKind: 'tabbar',
      tabIndex: 2
    },
    { config, groupLayouts }
  )
  assert.ok(forward)
  assert.equal(forward.outerTouched, false)
  assert.equal(forward.nextOuter, null)
  assert.deepEqual(forward.nextGroups['g-1'].root.tabs, ['gv-2', 'gv-1', 'gv-3'])
  assert.equal(forward.nextGroups['g-1'].root.activeTabIndex, 1)

  // Backward reorder with out-of-range index clamped to start
  const backward = computeCrossBoundaryDrop(
    {
      tabIds: ['gv-3'],
      activeTabId: 'gv-3',
      sourceKind: 'group',
      targetKind: 'group',
      sourceGroupId: 'g-1',
      targetGroupId: 'g-1',
      sourcePaneId: 'gp-1',
      targetPaneId: 'gp-1',
      hoverKind: 'tabbar',
      tabIndex: 0
    },
    { config, groupLayouts }
  )
  assert.ok(backward)
  assert.deepEqual(backward.nextGroups['g-1'].root.tabs, ['gv-3', 'gv-1', 'gv-2'])
  assert.equal(backward.nextGroups['g-1'].root.activeTabIndex, 0)
})

test('computeCrossBoundaryDrop rejects dropping a group tab into a group and moves normal views in', () => {
  const config = makeSplitOuter()
  const groupLayouts = {
    'g-1': {
      root: { id: 'gp-1', tabs: ['gv-1'], activeTabIndex: 0 }
    }
  }

  // Reject dropping a group tab into a nested group.
  const rejected = computeCrossBoundaryDrop(
    {
      tabIds: ['g-1'],
      activeTabId: 'g-1',
      sourceKind: 'outer',
      targetKind: 'group',
      sourceGroupId: null,
      targetGroupId: 'g-1',
      sourcePaneId: 'p-left',
      targetPaneId: 'gp-1',
      hoverKind: 'tabbar',
      tabIndex: 1
    },
    { config, groupLayouts }
  )
  assert.equal(rejected, null)

  // Allow moving normal view tab v-a from outer into nested group g-1.
  const moved = computeCrossBoundaryDrop(
    {
      tabIds: ['v-a'],
      activeTabId: 'v-a',
      sourceKind: 'outer',
      targetKind: 'group',
      sourceGroupId: null,
      targetGroupId: 'g-1',
      sourcePaneId: 'p-left',
      targetPaneId: 'gp-1',
      hoverKind: 'tabbar',
      tabIndex: 1
    },
    { config, groupLayouts }
  )
  assert.ok(moved)
  assert.equal(moved.outerTouched, true)
  assert.deepEqual(moved.nextOuter.root.views[0].tabs, ['g-1'])
  assert.deepEqual(moved.nextGroups['g-1'].root.tabs, ['gv-1', 'v-a'])
  assert.equal(moved.nextGroups['g-1'].root.activeTabIndex, 1)
})

test('computeCrossBoundaryDrop closes empty nested group and removes its owning group tab from outer', () => {
  const config = makeSplitOuter()
  const groupLayouts = {
    'g-1': {
      root: { id: 'gp-1', tabs: ['gv-only'], activeTabIndex: 0 }
    }
  }

  const res = computeCrossBoundaryDrop(
    {
      tabIds: ['gv-only'],
      activeTabId: 'gv-only',
      sourceKind: 'group',
      targetKind: 'outer',
      sourceGroupId: 'g-1',
      targetGroupId: null,
      sourcePaneId: 'gp-1',
      targetPaneId: 'p-right',
      hoverKind: 'tabbar',
      tabIndex: 1
    },
    { config, groupLayouts }
  )
  assert.ok(res)
  assert.equal(res.outerTouched, true)
  assert.equal('g-1' in res.nextGroups, false)
  // p-left only had v-a and g-1; removing g-1 leaves v-a in p-left
  assert.deepEqual(res.nextOuter.root.views[0].tabs, ['v-a'])
  assert.deepEqual(res.nextOuter.root.views[1].tabs, ['v-b', 'gv-only'])
  assert.equal(res.nextOuter.root.views[1].activeTabIndex, 1)
})

test('computeCrossBoundaryDrop returns null for empty or malformed payloads', () => {
  const config = makeSplitOuter()
  const groupLayouts = {}
  assert.equal(computeCrossBoundaryDrop(null, { config, groupLayouts }), null)
  assert.equal(computeCrossBoundaryDrop({ tabIds: [] }, { config, groupLayouts }), null)
})
