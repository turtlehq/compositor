import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createMenuRegistry,
  createSettingsRegistry,
  projectSettingsToMenuItems,
  registerSettingsMenuBridge
} from '../src/contributions.js'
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
    'shell.navigator', 'shell.inspector', 'rail.bar', 'rail.lens', 'nav.view', 'nav.group',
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

  // Projected component settings & deep links on tab/bar/rail surfaces
  const settingState = { collapseInactiveTabs: true, collapseAllTabs: false, hideTabBar: false, hideToolbar: false, railPosition: 'left', mirrorSidebarsWithRail: true }
  const settingCtx = {
    ...ctx,
    getSetting: (k) => settingState[k],
    setSetting: (k, v) => { settingState[k] = v },
    openSettings: () => {}
  }
  const paneTabIds = menuRegistry.resolve('pane.tab', settingCtx).items.filter((i) => !i.separator).map((i) => i.id)
  for (const id of ['ctx-collapse-tabs', 'ctx-collapse-all-tabs', 'ctx-hide-tab-bar', 'ctx-hide-toolbar', 'ctx-open-settings-tabs']) {
    assert.ok(paneTabIds.includes(id), `pane.tab missing ${id}`)
  }
  const paneBarIds = menuRegistry.resolve('pane.bar', settingCtx).items.filter((i) => !i.separator).map((i) => i.id)
  for (const id of ['ctx-collapse-tabs', 'ctx-collapse-all-tabs', 'ctx-hide-tab-bar', 'ctx-hide-toolbar', 'ctx-open-settings-tabs']) {
    assert.ok(paneBarIds.includes(id), `pane.bar missing ${id}`)
  }
  const pinBarIds = menuRegistry.resolve('pin.bar', settingCtx).items.filter((i) => !i.separator).map((i) => i.id)
  for (const id of ['ctx-collapse-tabs', 'ctx-collapse-all-tabs', 'ctx-open-settings-tabs']) {
    assert.ok(pinBarIds.includes(id), `pin.bar missing ${id}`)
  }
  const railBarItems = menuRegistry.resolve('rail.bar', settingCtx).items.filter((i) => !i.separator)
  const railBarIds = railBarItems.map((i) => i.id)
  for (const id of ['ctx-rail-pos', 'ctx-rail-mirror-sidebars', 'ctx-open-settings-shell']) {
    assert.ok(railBarIds.includes(id), `rail.bar missing ${id}`)
  }
  const railPosItem = railBarItems.find((i) => i.id === 'ctx-rail-pos')
  assert.equal(railPosItem.kind, 'segmented')
  assert.deepEqual(railPosItem.options.map((o) => o.value), ['left', 'bottom', 'right'])
  const mirrorItem = railBarItems.find((i) => i.id === 'ctx-rail-mirror-sidebars')
  assert.equal(mirrorItem.kind, 'switch')
  assert.equal(mirrorItem.checked, true)
  assert.equal(mirrorItem.keepOpen, true)
  const railLensChainIds = menuRegistry.resolve(['rail.lens', 'rail.bar'], settingCtx).items.filter((i) => !i.separator).map((i) => i.id)
  for (const id of ['ctx-rail-move-prev', 'ctx-rail-remove', 'ctx-rail-pos', 'ctx-rail-mirror-sidebars', 'ctx-open-settings-shell']) {
    assert.ok(railLensChainIds.includes(id), `['rail.lens', 'rail.bar'] missing ${id}`)
  }
})

test('settings-to-menu bridge: scope/surface filters, toggle/radio/cycle projection, deep-link, dispose', () => {
  const sReg = createSettingsRegistry()
  const mReg = createMenuRegistry()
  sReg.register({
    id: 'test.widget',
    section: { id: 'widget', group: 'Test', label: 'Widget', order: 1 },
    fields: [
      { key: 'compact', label: 'Compact mode', type: 'boolean', default: false, scope: 'component', surfaces: ['widget.bar', 'widget.item'], menuOrder: 20, menuId: 'w-compact' },
      { key: 'side', label: 'Side', type: 'select', default: 'left', scope: 'component', options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }], surfaces: ['widget.bar'], menuMode: 'radio', menuOptionPrefix: 'Side: ', menuOrder: 10 },
      { key: 'density', label: 'Density', type: 'select', default: 'cozy', scope: 'pane', options: ['cozy', 'compact'], surface: 'widget.item', menuMode: 'cycle', menuOrder: 5 },
      { key: 'tabSize', label: 'Tab size', type: 'number', default: 2, min: 1, max: 8, step: 1, scope: 'component', surface: 'widget.bar', menuOrder: 30 },
      { key: 'title', label: 'Title', type: 'string', default: 'Demo', scope: 'component', surface: 'widget.bar', menuOrder: 40 },
      { key: 'hidden', label: 'Hidden', type: 'boolean', default: true, scope: 'global' }
    ]
  })

  assert.throws(() => sReg.register({ id: 'bad.scope', fields: [{ key: 'x', type: 'boolean', default: false, scope: 'invalid' }] }))
  assert.throws(() => sReg.register({ id: 'bad.mode', fields: [{ key: 'y', type: 'select', default: 'a', options: ['a'], menuMode: 'weird' }] }))

  assert.deepEqual(sReg.getSchema({ surface: 'widget.bar' }).map((f) => f.key), ['compact', 'side', 'tabSize', 'title'])
  assert.deepEqual(sReg.getSchema({ scope: 'pane' }).map((f) => f.key), ['density'])

  const state = { compact: false, side: 'left', density: 'cozy', tabSize: 2, title: 'Demo' }
  let openedSection = null
  const ctx = {
    getSetting: (k) => state[k],
    setSetting: (k, v) => { state[k] = v },
    openSettings: (sec) => { openedSection = sec }
  }

  const direct = projectSettingsToMenuItems(sReg.getSchema({ surface: 'widget.item' }), ctx)
  assert.deepEqual(direct.map((i) => i.id), ['ctx-setting-density', 'w-compact'])
  assert.equal(direct[1].kind, 'switch')
  assert.equal(direct[1].checked, false)
  assert.equal(direct[1].keepOpen, true)
  direct[0].onSelect()
  direct[1].onChange(true)
  assert.equal(state.density, 'compact')
  assert.equal(state.compact, true)

  const dispose = registerSettingsMenuBridge(mReg, sReg, [
    { id: 'bridge.bar', region: 'widget.bar', title: 'Widget', sectionId: 'widget', settingsLabel: 'Widget Settings...' }
  ])
  const resolved = mReg.resolve('widget.bar', ctx)
  assert.equal(resolved.title, 'Widget')
  assert.deepEqual(
    resolved.items.map((i) => (i.separator ? '---' : i.id)),
    ['ctx-setting-side-left', 'ctx-setting-side-right', 'w-compact', 'ctx-setting-tabSize', 'ctx-setting-title', '---', 'ctx-open-settings-widget']
  )
  assert.equal(resolved.items[0].icon, 'check')
  assert.equal(resolved.items[1].icon, undefined)
  assert.equal(resolved.items[2].kind, 'switch')
  assert.equal(resolved.items[2].checked, true)
  assert.equal(resolved.items[3].kind, 'number')
  assert.equal(resolved.items[3].value, 2)
  assert.equal(resolved.items[4].kind, 'input')
  assert.equal(resolved.items[4].value, 'Demo')
  resolved.items[1].onSelect()
  assert.equal(state.side, 'right')
  resolved.items[6].onSelect()
  assert.equal(openedSection, 'widget')

  assert.equal(dispose(), true)
  assert.equal(dispose(), false)
  assert.equal(mReg.resolve('widget.bar', ctx).items.length, 0)
})
