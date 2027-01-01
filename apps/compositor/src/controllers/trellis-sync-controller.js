// Thin controller composing createProblemsStore + createTrellisStageStore for App.svelte.
// Keeps App.svelte minimal while auto-connecting when an explicit Trellis Hub config is present
// and providing echo-free debounced push triggers for settings and formula sheets (TRL-58).
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { getLaunchArgs } from '#platform'
import {
  readSheet,
  resetFormulas,
  setFormula,
  subscribeFormulaSheet,
  validateFormula
} from '../motion/formula-sheet.js'
import { createProblemsStore } from '../model/problems-store.js'
import { createLocalStageStore, validateStageSnapshot } from '../model/stage-store.js'
import { createTrellisStageStore, resolveTrellisConfig } from '../model/trellis-store.js'
import { applySettingsObject } from '../settings/settings-json.js'

export function createTrellisSyncController(opts = {}) {
  const problems = createProblemsStore()
  const localStore = opts.localStore ?? createLocalStageStore()
  const pushDebounceMs =
    Number.isFinite(opts.pushDebounceMs) && opts.pushDebounceMs >= 0 ? opts.pushDebounceMs : 250
  const setTimeoutFn = opts.setTimeout ?? globalThis.setTimeout
  const clearTimeoutFn = opts.clearTimeout ?? globalThis.clearTimeout

  let applyingRemote = false
  let settingsPushTimer = null
  let formulasPushTimer = null
  let pendingSettingsObj = null

  const store = createTrellisStageStore({
    localStore,
    problems,
    request: opts.request,
    storage: opts.storage,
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
      applyingRemote = true
      try {
        opts.onRemoteSettings?.(next, changedKeys)
      } finally {
        applyingRemote = false
      }
    },
    onRemoteFormulas: (overrides) => {
      // Atomic sheet already validated every leaf before calling this callback.
      applyingRemote = true
      try {
        resetFormulas()
        const keys = Object.keys(overrides)
        for (let i = 0; i < keys.length; i++) {
          setFormula(keys[i], overrides[keys[i]])
        }
        opts.onRemoteFormulas?.(overrides)
      } finally {
        applyingRemote = false
      }
    },
    onRemoteStage: (snap) => {
      applyingRemote = true
      try {
        opts.onRemoteStage?.(snap)
      } finally {
        applyingRemote = false
      }
    }
  })

  function schedulePushSettings(settingsObj) {
    if (applyingRemote || !store.getStatus().connected) return false
    pendingSettingsObj = settingsObj
    if (settingsPushTimer !== null) clearTimeoutFn(settingsPushTimer)
    if (pushDebounceMs === 0) {
      const payload = pendingSettingsObj
      pendingSettingsObj = null
      void store.pushSettings(payload)
      return true
    }
    settingsPushTimer = setTimeoutFn(() => {
      settingsPushTimer = null
      const payload = pendingSettingsObj
      pendingSettingsObj = null
      if (payload && store.getStatus().connected) void store.pushSettings(payload)
    }, pushDebounceMs)
    return true
  }

  function schedulePushFormulas() {
    if (applyingRemote || !store.getStatus().connected) return false
    if (formulasPushTimer !== null) clearTimeoutFn(formulasPushTimer)
    const flush = () => {
      formulasPushTimer = null
      if (!store.getStatus().connected) return
      const res = readSheet()
      if (res && res.ok && res.sheet) {
        void store.pushFormulas(res.sheet.overrides || {}, res.sheet.revision || 0)
      }
    }
    if (pushDebounceMs === 0) {
      flush()
      return true
    }
    formulasPushTimer = setTimeoutFn(flush, pushDebounceMs)
    return true
  }

  const offFormulas = subscribeFormulaSheet(() => {
    schedulePushFormulas()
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

  function dispose() {
    offFormulas()
    if (settingsPushTimer !== null) {
      clearTimeoutFn(settingsPushTimer)
      settingsPushTimer = null
    }
    if (formulasPushTimer !== null) {
      clearTimeoutFn(formulasPushTimer)
      formulasPushTimer = null
    }
    store.stopPolling()
  }

  return {
    problems,
    store,
    load: () => store.load(),
    save: (state) => {
      if (applyingRemote) return true
      return store.save(state)
    },
    clear: () => store.clear(),
    subscribe: (fn) => store.subscribe(fn),
    subscribeStatus: (fn) => store.subscribeStatus(fn),
    getStatus: () => store.getStatus(),
    connect: (cfg, connectOpts) => store.connect(cfg, connectOpts),
    disconnect: () => store.disconnect(),
    pull: () => store.pull(),
    syncNow: (direction) => store.syncNow(direction),
    pushSettings: (settingsObj) => store.pushSettings(settingsObj),
    pushFormulas: (overrides, rev) => store.pushFormulas(overrides, rev),
    schedulePushSettings,
    schedulePushFormulas,
    dispose
  }
}
