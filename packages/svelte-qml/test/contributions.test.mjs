import test from 'node:test'
import assert from 'node:assert/strict'
import { createMenuRegistry, createSettingsRegistry } from '../src/contributions.js'
import { menuRegistry, settingsRegistry, BUILTIN_SETTING_SECTION_IDS } from '../../../apps/compositor/src/contributions/index.js'
import { SETTINGS_SECTIONS, SETTINGS_SCHEMA } from '../../../apps/compositor/src/settings/settings-schema.js'

test('menu registry: ordering, when predicates, multi-region chains, separators, replace, dispose', () => {
  const reg = createMenuRegistry()
  let ticks = 0
  const unsub = reg.subscribe(() => { ticks += 1 })

  const d1 = reg.register({
    id: 'b',
    region: 'pane.tab',
    group: 'actions',
    priority: 20,
    items: () => [{ id: 'b1', label: 'B1' }, null]
  })
  reg.register({
    id: 'a',
    region: 'pane.tab',
    group: 'actions',
    priority: 10,
    title: (ctx) => ctx.name,
    items: () => [{ id: 'a1', label: 'A1' }]
  })
  reg.register({
    id: 'c',
    region: 'pane.tab',
    group: 'danger',
    priority: 50,
    when: (ctx) => ctx.allowClose,
    items: () => [{ id: 'c1', label: 'Close' }]
  })
  reg.register({
    id: 'ws',
    region: 'workspace',
    group: 'workspace',
    priority: 10,
    items: () => [{ id: 'w1', label: 'Reset' }]
  })

  // Same-priority tie-break by registration order
  reg.register({
    id: 'a2',
    region: 'pane.tab',
    group: 'actions',
    priority: 10,
    items: () => [{ id: 'a2', label: 'A2' }]
  })

  const r1 = reg.resolve(['pane.tab', 'workspace'], { name: 'Editor', allowClose: false })
  assert.equal(r1.title, 'Editor')
  assert.deepEqual(
    r1.items.map((it) => (it.separator ? '---' : it.id)),
    ['a1', 'a2', 'b1', '---', 'w1']
  )

  const r2 = reg.resolve(['pane.tab', 'workspace'], { name: 'Editor', allowClose: true })
  assert.deepEqual(
    r2.items.map((it) => (it.separator ? '---' : it.id)),
    ['a1', 'a2', 'b1', '---', 'c1', '---', 'w1']
  )

  // Duplicate id throws unless replace: true
  assert.throws(() => reg.register({ id: 'a', region: 'pane.tab', items: [] }))
  reg.register({ id: 'a', region: 'pane.tab', group: 'actions', priority: 10, items: () => [{ id: 'a1-new', label: 'A1+' }] }, { replace: true })
  const r3 = reg.resolve('pane.tab', { allowClose: false })
  assert.equal(r3.items[0].id, 'a1-new')

  // Idempotent dispose
  assert.equal(d1(), true)
  assert.equal(d1(), false)
  assert.ok(!reg.resolve('pane.tab', { allowClose: false }).items.some((it) => it.id === 'b1'))

  // Collapses leading/trailing/consecutive separators
  reg.clear()
  reg.register({
    id: 'seps',
    region: 'x',
    items: [{ separator: true }, { id: 'one' }, { separator: true }, { separator: true }, { id: 'two' }, { separator: true }]
  })
  assert.deepEqual(reg.resolve('x').items.map((it) => (it.separator ? '---' : it.id)), ['one', '---', 'two'])

  assert.ok(ticks >= 6)
  unsub()
})

test('settings registry: section ordering, uniqueness, platform filtering, defaults cloning, validation', () => {
  const reg = createSettingsRegistry()
  let ticks = 0
  const unsub = reg.subscribe(() => { ticks += 1 })

  const d1 = reg.register({
    id: 'ext.second',
    section: { id: 'second', group: 'Apps', label: 'Second', order: 20 },
    fields: [
      { key: 'mode', type: 'select', default: 'fast', options: [{ value: 'fast', label: 'Fast' }, 'safe'] },
      { key: 'tags', type: 'object', default: { a: 1 } }
    ]
  })
  reg.register({
    id: 'ext.first',
    section: { id: 'first', group: 'Core', label: 'First', order: 10 },
    fields: [
      { key: 'enabled', type: 'boolean', default: true },
      { key: 'count', type: 'number', default: 5, min: 1, max: 10 },
      { key: 'label', type: 'string', default: 'hi' },
      { key: 'webOnly', type: 'action', default: null, platformOnly: ['web'] }
    ]
  })

  assert.deepEqual(reg.getSections().map((s) => s.id), ['first', 'second'])
  assert.deepEqual(reg.getSectionGroups(), ['Core', 'Apps'])
  assert.equal(reg.getSchema({ platform: 'qml' }).some((f) => f.key === 'webOnly'), false)
  assert.equal(reg.getSchema({ platform: 'web' }).some((f) => f.key === 'webOnly'), true)
  assert.equal(reg.getFieldsForSection('second').length, 2)

  // Duplicate section id and duplicate field key rejected
  assert.throws(() => reg.register({ id: 'dup.sec', section: { id: 'first', group: 'Core', label: 'Dup' }, fields: [] }))
  assert.throws(() => reg.register({ id: 'dup.key', section: { id: 'third', group: 'Core', label: 'Third' }, fields: [{ key: 'enabled', type: 'boolean', default: false }] }))
  // Select without options rejected
  assert.throws(() => reg.register({ id: 'bad.sel', fields: [{ key: 's', type: 'select', default: 'x' }] }))

  // Defaults are cloned
  const def1 = reg.getDefaults()
  def1.tags.a = 999
  assert.equal(reg.getDefaults().tags.a, 1)

  // Validation
  assert.deepEqual(reg.validatePatch({ enabled: false, count: 8, mode: 'safe', label: 'ok', tags: { b: 2 } }), {
    ok: true,
    values: { enabled: false, count: 8, mode: 'safe', label: 'ok', tags: { b: 2 } }
  })
  const bad = reg.validatePatch({ enabled: 'yes', count: 99, mode: 'nope', unknown: 1 })
  assert.equal(bad.ok, false)
  assert.equal(bad.errors.length, 4)

  const ignored = reg.validatePatch({ enabled: true, unknown: 1 }, { ignoreUnknown: true })
  assert.deepEqual(ignored, { ok: true, values: { enabled: true } })

  assert.equal(d1(), true)
  assert.equal(reg.schemaKeySet().has('mode'), false)
  assert.ok(ticks >= 3)
  unsub()
})

test('compositor contributions register all canonical settings and menu regions', () => {
  assert.deepEqual(
    settingsRegistry.getSections().map((s) => s.id),
    SETTINGS_SECTIONS.map((s) => s.id)
  )
  assert.equal(BUILTIN_SETTING_SECTION_IDS.size, SETTINGS_SECTIONS.length)
  const keys = settingsRegistry.schemaKeySet()
  for (const entry of SETTINGS_SCHEMA) {
    assert.ok(keys.has(entry.key), `missing settings key ${entry.key}`)
  }

  const expectedRegions = [
    'workspace', 'workspace.tab', 'shell.top', 'shell.bottom',
    'shell.navigator', 'shell.inspector', 'rail.lens', 'nav.view', 'nav.group',
    'nav.pinned', 'pane.tab', 'pane.bar', 'pin.tab', 'pin.bar',
    'pane.menu', 'pane.menu.group'
  ]
  const ctx = {
    activeDesk: 0,
    deskIndex: 1,
    hasPanes: true,
    canReload: true,
    wsLabel: (i) => `Workspace ${i + 1}`,
    deskIcons: ['layers', 'code'],
    loc: { groupId: null },
    node: { label: 'Group', collapsed: false },
    hasPinGroup: true,
    pane: { tabs: ['a', 'b'] },
    activeTabId: 'a',
    tabId: 'a',
    hasPane: true,
    tabCount: 2,
    canH: true,
    canV: true,
    canUngroup: true,
    hasUngroupTabs: true,
    hasPinActiveTab: true,
    hasNewGroupTab: true,
    fullscreenItem: { id: 'ctx-pane-fullscreen', label: 'Pane fullscreen', icon: 'maximize' }
  }
  for (const region of expectedRegions) {
    const res = menuRegistry.resolve(region, ctx)
    assert.ok(res.items.length > 0, `region ${region} should resolve items`)
  }
  const paneMenuNames = menuRegistry.resolve('pane.menu', ctx).items.filter((i) => !i.separator).map((i) => i.objectName)
  for (const name of ['pane-menu-split-right', 'pane-menu-split-down', 'pane-menu-ungroup', 'pane-menu-fullscreen', 'pane-menu-move-left', 'pane-menu-move-right', 'pane-menu-new-tab', 'pane-menu-pin', 'pane-menu-new-group', 'pane-menu-close']) {
    assert.ok(paneMenuNames.includes(name), `missing ${name}`)
  }
  const groupMenuNames = menuRegistry.resolve('pane.menu.group', ctx).items.filter((i) => !i.separator).map((i) => i.objectName)
  for (const name of ['group-menu-split-right', 'group-menu-split-down', 'group-menu-new-tab', 'group-menu-pin', 'group-menu-fullscreen', 'group-menu-new-group', 'group-menu-close']) {
    assert.ok(groupMenuNames.includes(name), `missing ${name}`)
  }
})
