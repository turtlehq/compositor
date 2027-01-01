import test from 'node:test'
import assert from 'node:assert/strict'
import { focusBandKey, resolveTabFocusContext } from '../../../apps/compositor/src/layout/focus-context.js'

function findPaneNodeById(node, id) {
  if (!node) return null
  if (Array.isArray(node.tabs)) return node.id === id ? node : null
  for (const child of node.views ?? []) {
    const found = findPaneNodeById(child, id)
    if (found) return found
  }
  return null
}

function findFirstTabGroup(node) {
  if (!node) return null
  if (Array.isArray(node.tabs)) return node
  for (const child of node.views ?? []) {
    const found = findFirstTabGroup(child)
    if (found) return found
  }
  return null
}

test('resolveTabFocusContext uses chrome band on outer pane tab strip', () => {
  const outerPane = {
    id: 'p-main',
    config: { id: 'p-main', tabs: ['v-a', 'g-1'], activeTabIndex: 1 },
  }
  const ctx = resolveTabFocusContext({
    outerPane,
    bandByKey: { [focusBandKey(null, 'p-main')]: 'chrome' },
    groupLayouts: {
      'g-1': { root: { id: 'gp-in', tabs: ['deep'], activeTabIndex: 0 } },
    },
    nestedFocusByGroup: {},
    findPaneNodeById,
    findFirstTabGroup,
  })
  assert.equal(ctx.scope, 'workspace')
  assert.equal(ctx.paneId, 'p-main')
  assert.equal(ctx.band, 'chrome')
})

test('resolveTabFocusContext drills nested group on body band', () => {
  const outerPane = {
    id: 'p-main',
    config: { id: 'p-main', tabs: ['v-a', 'g-1'], activeTabIndex: 1 },
  }
  const ctx = resolveTabFocusContext({
    outerPane,
    bandByKey: {},
    groupLayouts: {
      'g-1': { root: { id: 'gp-in', tabs: ['deep-a', 'deep-b'], activeTabIndex: 0 } },
    },
    nestedFocusByGroup: { 'g-1': 'gp-in' },
    findPaneNodeById,
    findFirstTabGroup,
  })
  assert.equal(ctx.scope, 'group')
  assert.equal(ctx.groupId, 'g-1')
  assert.equal(ctx.paneId, 'gp-in')
  assert.equal(ctx.paneConfig.tabs.length, 2)
})