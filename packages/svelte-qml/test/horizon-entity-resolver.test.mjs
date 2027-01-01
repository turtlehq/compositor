import test from 'node:test'
import assert from 'node:assert/strict'
import { computeLayoutRects } from '@turtle.tech/compositor'
import {
  PROJECTION_DESCRIPTORS,
  createEntityRef,
  createHorizonEntityResolver,
  executeEntityAction,
  formatEntityUri,
  isValidEntityUri,
  parseEntityUri
} from '../../../apps/compositor/src/model/entity-resolver.js'
import { createStageCommandBus } from '../../../apps/compositor/src/commands/stage-commands.js'
import { createProblemsStore } from '../../../apps/compositor/src/model/problems-store.js'
import { compileDeskRecipe } from '../../../apps/compositor/src/layout/desk-recipes.js'
import { deserializeStageSnapshot, serializeStageSnapshot } from '../../../apps/compositor/src/model/stage-store.js'
import { runLocalSlashCommand } from '../../../apps/compositor/src/model/agent-client.svelte.js'

const METRICS = { gap: 6, outerPadding: 0, minPaneW: 120, minPaneH: 80 }

test('EntityRef URIs and projection descriptors are valid and JSON-serializable', () => {
  const parsed = parseEntityUri('trellis://entity/note-42')
  assert.deepEqual(parsed, {
    ok: true,
    uri: 'trellis://entity/note-42',
    scheme: 'trellis',
    kind: 'entity',
    id: 'note-42'
  })
  assert.equal(formatEntityUri({ scheme: 'trellis', kind: 'entity', id: 'note-42' }), 'trellis://entity/note-42')
  assert.equal(formatEntityUri({ scheme: 'file', id: 'DESIGN.md' }), 'file://DESIGN.md')
  assert.equal(isValidEntityUri('agent://main'), true)
  assert.equal(isValidEntityUri('ftp://unsupported'), false)
  assert.equal(isValidEntityUri('not-a-uri'), false)

  const roundTripProj = JSON.parse(JSON.stringify(PROJECTION_DESCRIPTORS))
  assert.deepEqual(roundTripProj.chip.supportsActions, ['open', 'insert'])
  assert.deepEqual(roundTripProj.pane.supportsActions, ['open', 'split', 'pin'])

  const built = createEntityRef({
    uri: 'trellis://entity/roadmap',
    title: 'Roadmap',
    subtitle: 'Epic',
    projection: 'pane',
    meta: { count: 3 }
  })
  assert.equal(built.ok, true)
  assert.deepEqual(JSON.parse(JSON.stringify(built.ref)), built.ref)
  assert.equal(createEntityRef({ uri: 'bad' }).ok, false)
})

test('createHorizonEntityResolver answers mentions, location-bar, commands, and open-tabs deterministically', () => {
  const resolver = createHorizonEntityResolver({
    getSnapshot: () => ({
      desks: [{ root: { id: 'p-1', tabs: ['v-main', 'v-note'], activeTabIndex: 0 } }],
      deskNames: ['Main Desk'],
      viewTitles: { 'v-main': 'Editor', 'v-note': 'Sprint Notes' },
      viewIcons: { 'v-main': 'code', 'v-note': 'file' },
      viewUris: { 'v-note': 'trellis://entity/sprint-notes' }
    }),
    getRecents: () => [
      { uri: 'trellis://entity/horizon-roadmap', kind: 'entity', title: 'Horizon Roadmap', subtitle: 'Recent', icon: 'layers' }
    ],
    listCommands: () => [
      { id: 'desk.applyRecipe', title: 'Apply desk recipe', summary: 'Build a layout' },
      { id: 'stage.undo', title: 'Undo last command', summary: 'Revert state' }
    ]
  })

  // # restricts to open tabs
  const tabsOnly = resolver.resolve('#Sprint')
  assert.equal(tabsOnly.surface, 'open-tabs')
  assert.equal(tabsOnly.items.length, 1)
  assert.equal(tabsOnly.items[0].uri, 'trellis://entity/sprint-notes')

  // > restricts to commands
  const cmdsOnly = resolver.resolve('>recipe')
  assert.equal(cmdsOnly.items.length, 1)
  assert.equal(cmdsOnly.items[0].uri, 'command://desk.applyRecipe')

  // @ answers mention queries across tabs, graph, files, recents (no commands)
  const mention = resolver.resolve('@Horizon')
  assert.equal(mention.surface, 'mention')
  assert.ok(mention.items.some((r) => r.uri === 'trellis://entity/horizon-roadmap'))
  assert.ok(mention.items.every((r) => r.scheme !== 'command'))

  // Empty query returns deterministic ordering deduplicated by URI
  const a = resolver.resolve('')
  const b = resolver.resolve('')
  assert.deepEqual(a, b)
  const uris = a.items.map((r) => r.uri)
  assert.equal(new Set(uris).size, uris.length)

  // resolveUri falls back to parsed ref for arbitrary valid URIs
  const custom = resolver.resolveUri('trellis://entity/custom-123')
  assert.equal(custom.uri, 'trellis://entity/custom-123')
  assert.equal(custom.title, 'custom-123')
})

test('entity.resolve, entity.open, executeEntityAction, and /open slash command work with undo/redo', () => {
  let seq = 50
  const state = {
    desks: [{ id: 'd1', name: 'Workspace 1', icon: 'layers', root: { id: 'p-1', tabs: ['v-1'], activeTabIndex: 0 } }],
    activeDeskIndex: 0,
    viewTitles: { 'v-1': 'Main' },
    viewIcons: { 'v-1': 'file' },
    viewUris: {},
    pinned: []
  }

  const getSnap = () => ({
    version: 1,
    activeDeskIndex: state.activeDeskIndex,
    desks: state.desks.map((d) => ({ ...d, root: JSON.parse(JSON.stringify(d.root)) })),
    viewTitles: { ...state.viewTitles },
    viewIcons: { ...state.viewIcons },
    viewUris: { ...state.viewUris }
  })

  const resolver = createHorizonEntityResolver({
    getSnapshot: getSnap,
    listCommands: () => bus.listCommands()
  })

  const bus = createStageCommandBus({
    problems: createProblemsStore(),
    computeLayoutRects,
    metrics: METRICS,
    getSnapshot: getSnap,
    applySnapshot: (snap) => {
      state.activeDeskIndex = snap.activeDeskIndex
      state.desks = snap.desks.map((d) => ({ ...d, root: JSON.parse(JSON.stringify(d.root)) }))
      state.viewTitles = { ...snap.viewTitles }
      state.viewIcons = { ...snap.viewIcons }
      state.viewUris = { ...(snap.viewUris || {}) }
      return { ok: true }
    },
    resolveEntities: (q, ctx) => resolver.resolve(q, ctx),
    openEntity: ({ uri, title, icon, action }) => {
      const existing = Object.keys(state.viewUris).find((k) => state.viewUris[k] === uri)
      if (existing && action === 'open') return { ok: true, viewId: existing, reused: true }
      const newId = `v-${++seq}`
      state.viewTitles[newId] = title
      state.viewIcons[newId] = icon || 'file'
      state.viewUris[newId] = uri
      state.desks[0].root.tabs.push(newId)
      if (action === 'pin') state.pinned.push(newId)
      return { ok: true, viewId: newId, reused: false }
    }
  })

  const dry = bus.runCommand('entity.open', { uri: 'trellis://entity/roadmap', title: 'Roadmap' }, { dryRun: true })
  assert.equal(dry.ok, true)
  assert.equal(dry.data.dryRun, true)
  assert.equal(Object.keys(state.viewUris).length, 0)

  const badUri = bus.runCommand('entity.open', { uri: 'bogus://nope' })
  assert.equal(badUri.ok, false)
  assert.equal(badUri.error.code, 'invalidUri')

  const opened = bus.runCommand('entity.open', { uri: 'trellis://entity/roadmap', title: 'Roadmap' })
  assert.equal(opened.ok, true)
  assert.equal(opened.data.reused, false)
  assert.equal(state.viewUris[opened.data.viewId], 'trellis://entity/roadmap')

  const reused = bus.runCommand('entity.open', { uri: 'trellis://entity/roadmap' })
  assert.equal(reused.ok, true)
  assert.equal(reused.data.reused, true)
  assert.equal(reused.data.viewId, opened.data.viewId)

  const resolved = bus.runCommand('entity.resolve', { query: '#Roadmap' })
  assert.equal(resolved.ok, true)
  assert.equal(resolved.data.items[0].uri, 'trellis://entity/roadmap')

  const insertRes = executeEntityAction('insert', { uri: 'trellis://entity/roadmap', title: 'Roadmap' })
  assert.equal(insertRes.ok, true)
  assert.equal(insertRes.data.mentionText, '@[Roadmap](trellis://entity/roadmap)')

  const pinRes = executeEntityAction('pin', { uri: 'file://DESIGN.md', title: 'DESIGN.md' }, { stageBus: bus })
  assert.equal(pinRes.ok, true)
  assert.equal(state.pinned.length, 1)

  const undone = bus.runCommand('stage.undo')
  assert.equal(undone.ok, true)
  assert.equal(undone.data.command, 'entity.open')
  assert.equal(Object.values(state.viewUris).includes('file://DESIGN.md'), false)

  const slash = runLocalSlashCommand('/open trellis://entity/note-1 Note 1', bus)
  assert.equal(slash.handled, true)
  assert.equal(slash.ok, true)
  assert.equal(Object.values(state.viewUris).includes('trellis://entity/note-1'), true)
})

test('desk.applyRecipe and stage-store round-trip viewUris', () => {
  const compiled = compileDeskRecipe(
    {
      preset: 'split',
      panes: [
        { title: 'Roadmap', uri: 'trellis://entity/roadmap', icon: 'layers' },
        { title: 'DESIGN.md', uri: 'file://DESIGN.md', icon: 'file' }
      ]
    },
    { computeLayoutRects, metrics: METRICS }
  )
  assert.equal(compiled.ok, true)
  assert.equal(Object.keys(compiled.viewUris).length, 2)

  const serialized = serializeStageSnapshot({
    activeDesk: 0,
    desks: [compiled.config],
    deskNames: ['Entity Desk'],
    deskIcons: ['layers'],
    groupLayouts: {},
    pinConfig: { root: null },
    viewTitles: compiled.viewTitles,
    viewIcons: compiled.viewIcons,
    viewFavicons: {},
    viewUris: compiled.viewUris
  })
  const restored = deserializeStageSnapshot(serialized)
  assert.deepEqual(restored.viewUris, compiled.viewUris)
})
