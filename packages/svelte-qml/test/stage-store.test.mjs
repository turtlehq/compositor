import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createLocalStageStore,
  deserializeStageSnapshot,
  nextSeqFromSnapshot,
  serializeStageSnapshot,
  validateStageSnapshot
} from '../../../apps/compositor/src/model/stage-store.js'
import { getStorageItem, removeStorageItem, setStorageItem } from '../src/platform.js'
import {
  getStorageItem as webGetStorageItem,
  removeStorageItem as webRemoveStorageItem,
  setStorageItem as webSetStorageItem
} from '../src/platform-web.js'

function memStorage() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)) },
    removeItem: (k) => { m.delete(k) }
  }
}

test('stage store round-trips snapshot and notifies subscribers', () => {
  const storage = memStorage()
  const store = createLocalStageStore({ storage })
  const seen = []
  const unsub = store.subscribe((s) => seen.push(s))

  const raw = serializeStageSnapshot({
    activeDesk: 1,
    desks: [{ root: { tabs: ['a'], activeTabIndex: 0 } }, { root: { tabs: ['b'], activeTabIndex: 0 } }],
    deskNames: ['One', 'Two'],
    deskIcons: ['layers', 'code'],
    groupLayouts: { g1: { root: { tabs: ['c'], activeTabIndex: 0 } } },
    pinConfig: { root: null },
    viewTitles: { a: 'Alpha' },
    viewIcons: { a: 'file' },
    viewFavicons: {},
    railLenses: [
      { id: 'notes', label: 'Notes', icon: 'file' },
      { id: 'custom-1', label: 'Custom', icon: 'search', custom: true }
    ],
    activeLens: 'notes',
    sidebarLens: 'custom-1',
    material: 'solid',
    rim: 'lit',
    motionTier: 'reduced',
    collapseInactiveTabs: false,
    collapseAllTabs: true
  })
  assert.equal(store.save(raw), true)
  const loaded = store.load()
  assert.equal(loaded.activeDesk, 1)
  assert.equal(loaded.material, 'solid')
  assert.equal(loaded.rim, 'lit')
  assert.equal(loaded.motionTier, 'reduced')
  assert.equal(loaded.collapseInactiveTabs, false)
  assert.equal(loaded.collapseAllTabs, true)
  assert.deepEqual(loaded.railLenses.map((l) => l.id), ['workbench', 'notes', 'custom-1'])
  assert.equal(loaded.activeLens, 'notes')
  assert.equal(loaded.sidebarLens, 'custom-1')
  assert.equal(seen.length, 1)

  const legacySnap = deserializeStageSnapshot({
    desks: [{ root: { tabs: ['a'], activeTabIndex: 0 } }],
    railLenses: [{ id: 'inbox', label: 'Inbox', icon: 'mail' }],
    activeLens: 'inbox'
  })
  assert.equal(legacySnap.sidebarLens, 'inbox')

  assert.equal(store.clear(), true)
  assert.equal(store.load(), null)
  assert.equal(seen.length, 2)
  unsub()
})

test('stage store rejects corrupt payloads safely', () => {
  assert.equal(deserializeStageSnapshot(null), null)
  assert.equal(deserializeStageSnapshot([]), null)
  assert.equal(deserializeStageSnapshot({ desks: [] }), null)
  const storage = memStorage()
  storage.setItem('horizon-stage-snapshot:v1', '{not json')
  const store = createLocalStageStore({ storage })
  assert.equal(store.load(), null)
})

test('platform and platform-web storage helpers round-trip', () => {
  assert.equal(setStorageItem('turtle:test', 'qml-ok'), true)
  assert.equal(getStorageItem('turtle:test'), 'qml-ok')
  assert.equal(removeStorageItem('turtle:test'), true)
  assert.equal(getStorageItem('turtle:test'), null)

  assert.equal(webSetStorageItem('turtle:test-web', 'web-ok'), true)
  assert.equal(webGetStorageItem('turtle:test-web'), 'web-ok')
  assert.equal(webRemoveStorageItem('turtle:test-web'), true)
  assert.equal(webGetStorageItem('turtle:test-web'), null)
})

test('deserializeStageSnapshot deduplicates repeated view ids and clamps activeTabIndex', () => {
  const healed = deserializeStageSnapshot({
    desks: [
      {
        root: {
          direction: 'horizontal',
          splitPoints: [0.5],
          views: [
            { id: 'p-1', tabs: ['v-a', 'v-101', 'v-101', 'v-102'], activeTabIndex: 3 },
            { id: 'p-2', tabs: ['v-102', 'v-103'], activeTabIndex: 1 }
          ]
        }
      }
    ],
    pinConfig: { root: { id: 'p-pin', tabs: ['v-pin', 'v-pin'], activeTabIndex: 1 } }
  })
  assert.deepEqual(healed.desks[0].root.views[0].tabs, ['v-a', 'v-101', 'v-102'])
  assert.equal(healed.desks[0].root.views[0].activeTabIndex, 2)
  assert.deepEqual(healed.desks[0].root.views[1].tabs, ['v-103'])
  assert.equal(healed.desks[0].root.views[1].activeTabIndex, 0)
  assert.deepEqual(healed.pinConfig.root.tabs, ['v-pin'])
  assert.equal(healed.pinConfig.root.activeTabIndex, 0)
})

test('nextSeqFromSnapshot seeds above all restored ids and honors minSeq', () => {
  assert.equal(nextSeqFromSnapshot(null, 100), 100)
  const snap = {
    desks: [{ root: { id: 'p-main', tabs: ['v-main', 'v-108'], activeTabIndex: 0 } }],
    groupLayouts: { 'g-115': { root: { id: 'gp-119', tabs: ['v-112'], activeTabIndex: 0 } } },
    pinConfig: { root: { id: 'p-pin', tabs: ['v-124'], activeTabIndex: 0 } },
    viewTitles: { 'v-130': 'Latest' }
  }
  assert.equal(nextSeqFromSnapshot(snap, 100), 130)
  assert.equal(nextSeqFromSnapshot(snap, 200), 200)
})

test('validateStageSnapshot rejects duplicate view ids within the same desk', () => {
  const res = validateStageSnapshot({
    desks: [
      {
        root: {
          direction: 'horizontal',
          splitPoints: [0.5],
          views: [
            { id: 'p-1', tabs: ['v-101', 'v-102'], activeTabIndex: 0 },
            { id: 'p-2', tabs: ['v-101'], activeTabIndex: 0 }
          ]
        }
      }
    ]
  })
  assert.equal(res.ok, false)
  assert.match(res.error, /Duplicate view id "v-101" in desk 0/)
})
