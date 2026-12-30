import test from 'node:test'
import assert from 'node:assert/strict'
import { computeGroupDragPreview } from '../examples/horizon/drag-preview.js'

function twoPaneConfig() {
  return {
    version: 1,
    root: {
      direction: 'horizontal',
      views: [
        { id: 'pane-left', tabs: ['v1'], activeTabIndex: 0 },
        { id: 'pane-right', tabs: ['v2'], activeTabIndex: 0 },
      ],
      splitPoints: [0.5],
    },
  }
}
const layoutSize = { width: 1000, height: 600 }
const layoutOpts = { gap: 8, outerPadding: 8, minPaneW: 120, minPaneH: 80, resizerHitSize: 8 }

test('horizon drag preview: center drop expands target and hides source', () => {
  const config = twoPaneConfig()
  const before = JSON.stringify(config)
  const hover = {
    pane: { id: 'pane-right', config: config.root.views[1] },
    kind: 'center',
    ghostRect: { x: 504, y: 8, w: 488, h: 584 },
    blocked: false,
  }
  const preview = computeGroupDragPreview({
    config,
    sourcePaneId: 'pane-left',
    hover,
    tabIds: ['v1'],
    activeTabId: 'v1',
    layoutSize,
    layoutOpts,
  })
  assert.ok(preview)
  assert.equal(JSON.stringify(config), before, 'original config must not mutate')
  assert.equal(preview.targets.has('pane-left'), false)
  const right = preview.targets.get('pane-right')
  assert.deepEqual(right, { x: 8, y: 8, w: 984, h: 584 })
  assert.deepEqual(preview.ghostRect, { x: 8, y: 8, w: 984, h: 584 })
})

test('horizon drag preview: edge drop shrinks target into half', () => {
  const config = twoPaneConfig()
  const before = JSON.stringify(config)
  const hover = {
    pane: { id: 'pane-right', config: config.root.views[1] },
    kind: 'edge',
    side: 'left',
    ghostRect: { x: 504, y: 8, w: 244, h: 584 },
    blocked: false,
  }
  const preview = computeGroupDragPreview({
    config,
    sourcePaneId: 'pane-left',
    hover,
    tabIds: ['v1'],
    activeTabId: 'v1',
    layoutSize,
    layoutOpts,
  })
  assert.ok(preview)
  assert.equal(JSON.stringify(config), before)
  const right = preview.targets.get('pane-right')
  assert.deepEqual(right, { x: 504, y: 8, w: 488, h: 584 })
  assert.deepEqual(preview.ghostRect, { x: 8, y: 8, w: 488, h: 584 })
})

test('horizon drag preview: ignores blocked, tabbar, nested and same-pane hovers', () => {
  const config = twoPaneConfig()
  const pane = { id: 'pane-right', config: config.root.views[1] }
  const base = {
    config,
    sourcePaneId: 'pane-left',
    tabIds: ['v1'],
    activeTabId: 'v1',
    layoutSize,
    layoutOpts,
  }
  assert.equal(computeGroupDragPreview({ ...base, hover: { pane, kind: 'edge', side: 'left', blocked: true } }), null)
  assert.equal(computeGroupDragPreview({ ...base, hover: { pane, kind: 'tabbar', blocked: false } }), null)
  assert.equal(
    computeGroupDragPreview({ ...base, hover: { pane: { ...pane, groupId: 'g1' }, kind: 'center', blocked: false } }),
    null,
  )
  assert.equal(
    computeGroupDragPreview({
      ...base,
      sourcePaneId: 'pane-right',
      hover: { pane: { id: 'pane-right', config: config.root.views[1] }, kind: 'center', blocked: false },
    }),
    null,
  )
  assert.equal(computeGroupDragPreview({ ...base, hover: null }), null)
})
