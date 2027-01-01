import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createLocalStageStore,
  deserializeStageSnapshot,
  serializeStageSnapshot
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
  assert.equal(seen.length, 1)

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
