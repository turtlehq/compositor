// Thin controller composing createProblemsStore + createTrellisStageStore for App.svelte.
// Keeps App.svelte minimal while auto-connecting when an explicit Trellis Hub config is present.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { getLaunchArgs } from '#platform'
import { readSheet, resetFormulas, setFormula, validateFormula } from '../motion/formula-sheet.js'
import { createProblemsStore } from '../model/problems-store.js'
import { createLocalStageStore, validateStageSnapshot } from '../model/stage-store.js'
import { createTrellisStageStore, resolveTrellisConfig } from '../model/trellis-store.js'
import { applySettingsObject } from '../settings/settings-json.js'

export function createTrellisSyncController(opts = {}) {
  const problems = createProblemsStore()
  const localStore = opts.localStore ?? createLocalStageStore()

  const store = createTrellisStageStore({
    localStore,
    problems,
    validateSettings: (raw) =>
      applySettingsObject(raw, opts.getSettings?.() ?? {}, {
        iconChoices: opts.getIconChoices?.() ?? [],
        strict: true
      }),
    validateFormula,
    validateSnapshot: (candidate) =>
      validateStageSnapshot(candidate, {
        computeLayoutRects: opts.computeLayoutRects,
        metrics: opts.metrics
      }),
    getLocalStage: opts.getLocalStage,
    getLocalSettings: opts.getSettings,
    getLocalFormulas: () => readSheet(),
    onRemoteSettings: (next, changedKeys) => {
      opts.onRemoteSettings?.(next, changedKeys)
    },
    onRemoteFormulas: (overrides) => {
      // Atomic sheet already validated every leaf before calling this callback.
      resetFormulas()
      const keys = Object.keys(overrides)
      for (let i = 0; i < keys.length; i++) {
        setFormula(keys[i], overrides[keys[i]])
      }
      opts.onRemoteFormulas?.(overrides)
    },
    onRemoteStage: (snap) => {
      opts.onRemoteStage?.(snap)
    }
  })

  if (!opts.skipAutoConnect) {
    const search =
      typeof globalThis !== 'undefined' && globalThis.location && typeof globalThis.location.search === 'string'
        ? globalThis.location.search
        : ''
    const globalConfig = typeof globalThis !== 'undefined' ? globalThis.__TRELLIS_HUB__ : null
    const cfg = resolveTrellisConfig({
      launchArgs: getLaunchArgs(),
      search,
      globalConfig
    })
    if (cfg) {
      const conn = store.connect(cfg, { persist: false })
      if (conn.ok) void store.pull()
    }
  }

  return {
    problems,
    store,
    load: () => store.load(),
    save: (state) => store.save(state),
    clear: () => store.clear(),
    subscribe: (fn) => store.subscribe(fn),
    subscribeStatus: (fn) => store.subscribeStatus(fn),
    getStatus: () => store.getStatus(),
    connect: (cfg, connectOpts) => store.connect(cfg, connectOpts),
    disconnect: () => store.disconnect(),
    pull: () => store.pull(),
    syncNow: (direction) => store.syncNow(direction),
    pushSettings: (settingsObj) => store.pushSettings(settingsObj),
    pushFormulas: (overrides, rev) => store.pushFormulas(overrides, rev)
  }
}
