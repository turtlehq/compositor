// Serializable StageCommands bus & ADR-0017 descriptors for Horizon Compositor.
// Keyboard, menus, and agents call the same named commands with validation and dry-run.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().
import { resolveKeymap, validateShortcutOverrides } from '../model/keymap.js'
import { validateStageSnapshot } from '../model/stage-store.js'
import { parseEntityUri } from '../model/entity-resolver.js'
import { isBindableViewUri, resolveViewProjection } from '../model/view-projection.js'
import { compileDeskRecipe, DESK_RECIPE_PRESETS } from '../layout/desk-recipes.js'
import { applySettingsObject, snapshotFullSettings } from '../settings/settings-json.js'
import {
  readSheet as defaultReadSheet,
  resetFormulas as defaultResetFormulas,
  setFormula as defaultSetFormula,
  validateFormula as defaultValidateFormula
} from '../motion/formula-sheet.js'

const MAX_AUDIT = 50

export const STAGE_COMMAND_DESCRIPTORS = [
  // Workspaces
  {
    id: 'workspace.create',
    title: 'Create workspace',
    summary: 'Create a new workspace and switch to it.',
    args: {
      name: { type: 'string', required: false },
      icon: { type: 'string', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'workspace.switch',
    title: 'Switch workspace',
    summary: 'Switch to a workspace by index or relative delta.',
    args: {
      index: { type: 'number', required: false },
      delta: { type: 'number', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'workspace.rename',
    title: 'Rename workspace',
    summary: 'Rename the active (or indexed) workspace.',
    args: {
      name: { type: 'string', required: true },
      index: { type: 'number', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'workspace.setIcon',
    title: 'Set workspace icon',
    summary: 'Change the icon of the active (or indexed) workspace.',
    args: {
      icon: { type: 'string', required: true },
      index: { type: 'number', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'workspace.reset',
    title: 'Reset workspace',
    summary: 'Reset the active workspace layout to its default.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'confirm'
  },
  {
    id: 'desk.applyRecipe',
    title: 'Apply desk recipe',
    summary: 'Compile a declarative desk preset (single, split, coding, tri-column, grid-2x2) into the active or new workspace.',
    args: {
      preset: { type: 'enum', values: DESK_RECIPE_PRESETS, required: true },
      name: { type: 'string', required: false },
      icon: { type: 'string', required: false },
      createWorkspace: { type: 'boolean', required: false },
      panes: { type: 'array', required: false },
      ratios: { type: 'array', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'entity.resolve',
    title: 'Resolve entities',
    summary: 'Query the shared multi-provider entity resolver (tabs, recents, commands, graph, files).',
    args: {
      query: { type: 'string', required: false },
      surface: { type: 'string', required: false },
      kinds: { type: 'array', required: false },
      limit: { type: 'number', required: false }
    },
    mutating: false,
    dryRun: true,
    capabilities: ['stage:read'],
    confirm: 'free'
  },
  {
    id: 'entity.open',
    title: 'Open entity URI',
    summary: 'Open, split, or pin a URI-addressed EntityRef in the active workspace.',
    args: {
      uri: { type: 'string', required: true },
      title: { type: 'string', required: false },
      icon: { type: 'string', required: false },
      action: { type: 'enum', values: ['open', 'split', 'pin'], required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },

  // Panes & tabs
  {
    id: 'pane.split',
    title: 'Split pane',
    summary: 'Split the root or focused pane in the active workspace.',
    args: {
      direction: { type: 'enum', values: ['horizontal', 'vertical'], required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'pane.focusDirection',
    title: 'Focus pane direction',
    summary: 'Move focus to the neighboring pane in the given direction.',
    args: {
      direction: { type: 'enum', values: ['left', 'right', 'up', 'down'], required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'pane.close',
    title: 'Close pane',
    summary: 'Close the focused pane (confirms when multiple tabs are open).',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'pane.toggleFullscreen',
    title: 'Toggle pane fullscreen',
    summary: 'Toggle fullscreen for the focused pane or group.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'pane.toggleGroup',
    title: 'Group pane',
    summary: 'Group the focused pane and show its tab bar.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'pane.ungroupPane',
    title: 'Ungroup pane',
    summary: 'Ungroup a one-tab pane or dissolve a multi-tab pane into sibling panes.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'pane.leaveGroup',
    title: 'Leave pane group',
    summary: 'Move focus out of the active nested pane group.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'tab.new',
    title: 'New tab',
    summary: 'Open a new tab to the right of the active tab.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'tab.close',
    title: 'Close tab',
    summary: 'Close the focused tab.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'tab.reopenClosed',
    title: 'Reopen closed tab',
    summary: 'Reopen the most recently closed tab.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'tab.switch',
    title: 'Switch tab',
    summary: 'Cycle the active tab across panes; wrap onto the next workspace at the end.',
    args: {
      delta: { type: 'number', required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'tab.move',
    title: 'Move tab',
    summary: 'Move the active tab across panes; wrap onto the next workspace at the end.',
    args: {
      delta: { type: 'number', required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'tab.toggleFullscreen',
    title: 'Toggle tab fullscreen',
    summary: 'Toggle fullscreen for the active tab view.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'tab.togglePin',
    title: 'Pin or unpin tab',
    summary: 'Pin the active workspace tab, or unpin when inside the pin overlay.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },

  // Shell / chrome
  {
    id: 'pin.toggle',
    title: 'Toggle pin overlay',
    summary: 'Open or close the pinned overlay dialog.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'sidebar.toggle',
    title: 'Toggle sidebar',
    summary: 'Toggle left, right, or both sidebars.',
    args: {
      side: { type: 'enum', values: ['left', 'right', 'both'], required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'lens.step',
    title: 'Step lens',
    summary: 'Step to the previous or next rail lens.',
    args: {
      delta: { type: 'number', required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'lens.select',
    title: 'Select lens',
    summary: 'Select a rail lens by id.',
    args: {
      id: { type: 'string', required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'settings.open',
    title: 'Open settings',
    summary: 'Open the settings dialog at an optional section.',
    args: {
      section: { type: 'string', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'commandPalette.toggle',
    title: 'Toggle command palette',
    summary: 'Open or close the command palette.',
    args: {
      open: { type: 'boolean', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'shell.toggleZoom',
    title: 'Toggle shell UI zoom',
    summary: 'Toggle the shell zoom level between 1x and 1.25x.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },

  // Data plane
  {
    id: 'settings.get',
    title: 'Get settings',
    summary: 'Read the current validated settings object.',
    args: {},
    mutating: false,
    dryRun: true,
    capabilities: ['settings:read'],
    confirm: 'free'
  },
  {
    id: 'settings.patch',
    title: 'Patch settings',
    summary: 'Validate and atomically merge a settings patch object.',
    args: {
      patch: { type: 'object', required: true },
      strict: { type: 'boolean', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['settings:write'],
    confirm: 'free'
  },
  {
    id: 'shortcuts.list',
    title: 'List shortcuts',
    summary: 'List all resolved keyboard shortcuts and overrides.',
    args: {},
    mutating: false,
    dryRun: true,
    capabilities: ['settings:read'],
    confirm: 'free'
  },
  {
    id: 'shortcuts.set',
    title: 'Set shortcut override',
    summary: 'Validate and apply one or more shortcut overrides with conflict checking.',
    args: {
      overrides: { type: 'object', required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['settings:write'],
    confirm: 'free'
  },
  {
    id: 'shortcuts.reset',
    title: 'Reset shortcuts',
    summary: 'Reset one shortcut override by id, or all overrides when omitted.',
    args: {
      id: { type: 'string', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['settings:write'],
    confirm: 'free'
  },
  {
    id: 'formula.read',
    title: 'Read formula sheet',
    summary: 'Read the live runtime formula sheet or a single leaf path.',
    args: {
      path: { type: 'string', required: false }
    },
    mutating: false,
    dryRun: true,
    capabilities: ['formula:read'],
    confirm: 'free'
  },
  {
    id: 'formula.set',
    title: 'Set formula override',
    summary: 'Compile, validate, and apply a kernel-fn formula override.',
    args: {
      path: { type: 'string', required: true },
      expression: { type: 'string', required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['formula:write'],
    confirm: 'free'
  },
  {
    id: 'formula.reset',
    title: 'Reset formulas',
    summary: 'Reset one formula override by path, or all overrides when omitted.',
    args: {
      path: { type: 'string', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['formula:write'],
    confirm: 'free'
  },
  {
    id: 'stage.snapshot',
    title: 'Get stage snapshot',
    summary: 'Read the serializable StageSnapshot including desks, settings, shortcuts, and formula revision.',
    args: {},
    mutating: false,
    dryRun: true,
    capabilities: ['stage:read'],
    confirm: 'free'
  },
  {
    id: 'stage.applySnapshot',
    title: 'Apply stage snapshot',
    summary: 'Validate and atomically apply a StageSnapshot document.',
    args: {
      snapshot: { type: 'object', required: true }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'stage.undo',
    title: 'Undo last command',
    summary: 'Undo the most recent reversible stage command.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'stage.redo',
    title: 'Redo command',
    summary: 'Re-apply the most recently undone stage command.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'stage.history',
    title: 'Stage undo history',
    summary: 'Inspect current revision and undo/redo history.',
    args: {
      limit: { type: 'number', required: false }
    },
    mutating: false,
    dryRun: true,
    capabilities: ['stage:read'],
    confirm: 'free'
  },

  // Problems & Trellis sync
  {
    id: 'problems.list',
    title: 'List problems',
    summary: 'List active data-plane validation and Trellis sync problems.',
    args: {},
    mutating: false,
    dryRun: true,
    capabilities: ['stage:read'],
    confirm: 'free'
  },
  {
    id: 'problems.clear',
    title: 'Clear problems',
    summary: 'Clear one problem by id, a source group, or all problems.',
    args: {
      id: { type: 'string', required: false },
      source: { type: 'string', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'problems.toggle',
    title: 'Toggle problems panel',
    summary: 'Open or close the in-compositor Problems panel.',
    args: {
      open: { type: 'boolean', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'trellis.status',
    title: 'Trellis sync status',
    summary: 'Read the current TrellisDB Hub connection and sync status.',
    args: {},
    mutating: false,
    dryRun: true,
    capabilities: ['stage:read'],
    confirm: 'free'
  },
  {
    id: 'trellis.connect',
    title: 'Connect Trellis Hub',
    summary: 'Connect the stage store to a TrellisDB Hub URL and start an initial pull.',
    args: {
      url: { type: 'string', required: true },
      apiKey: { type: 'string', required: false },
      lane: { type: 'string', required: false },
      profile: { type: 'string', required: false },
      pollMs: { type: 'number', required: false },
      stream: { type: 'enum', values: ['off', 'sse', 'ws'], required: false },
      streamUrl: { type: 'string', required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'trellis.disconnect',
    title: 'Disconnect Trellis Hub',
    summary: 'Disconnect from the TrellisDB Hub and continue with local storage.',
    args: {},
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  },
  {
    id: 'trellis.sync',
    title: 'Sync with Trellis Hub',
    summary: 'Trigger a pull, push, or bidirectional sync with the connected TrellisDB Hub.',
    args: {
      direction: { type: 'enum', values: ['both', 'pull', 'push'], required: false }
    },
    mutating: true,
    dryRun: true,
    capabilities: ['stage:write'],
    confirm: 'free'
  }
]

const DESCRIPTOR_BY_ID = Object.create(null)
for (let i = 0; i < STAGE_COMMAND_DESCRIPTORS.length; i++) {
  DESCRIPTOR_BY_ID[STAGE_COMMAND_DESCRIPTORS[i].id] = STAGE_COMMAND_DESCRIPTORS[i]
}

/** Commands listed in the searchable command palette (TRL-53). */
export const PALETTE_COMMAND_IDS = new Set([
  'workspace.create',
  'workspace.reset',
  'pane.split',
  'pane.close',
  'pane.toggleFullscreen',
  'pane.toggleGroup',
  'pane.ungroupPane',
  'pane.leaveGroup',
  'tab.new',
  'tab.close',
  'tab.reopenClosed',
  'tab.toggleFullscreen',
  'tab.togglePin',
  'pin.toggle',
  'problems.toggle',
  'shell.toggleZoom',
  'stage.redo',
  'trellis.disconnect'
])

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function cloneJson(v) {
  return JSON.parse(JSON.stringify(v))
}

function validateArgs(desc, rawArgs) {
  const args = rawArgs === undefined || rawArgs === null ? {} : rawArgs
  if (!isPlainObject(args)) {
    return {
      ok: false,
      message: 'Command args must be an object',
      details: { field: 'args', expected: 'object', actual: Array.isArray(args) ? 'array' : typeof args }
    }
  }
  const schema = desc.args || {}
  const keys = Object.keys(schema)
  for (let i = 0; i < keys.length; i++) {
    const field = keys[i]
    const spec = schema[field]
    const val = args[field]
    if (val === undefined) {
      if (spec.required) {
        return {
          ok: false,
          message: `Missing required argument "${field}"`,
          details: { field, expected: spec.type, actual: 'undefined' }
        }
      }
      continue
    }
    if (spec.type === 'string') {
      if (typeof val !== 'string') {
        return { ok: false, message: `Argument "${field}" must be a string`, details: { field, expected: 'string', actual: typeof val } }
      }
    } else if (spec.type === 'number') {
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        return { ok: false, message: `Argument "${field}" must be a finite number`, details: { field, expected: 'number', actual: typeof val } }
      }
    } else if (spec.type === 'boolean') {
      if (typeof val !== 'boolean') {
        return { ok: false, message: `Argument "${field}" must be a boolean`, details: { field, expected: 'boolean', actual: typeof val } }
      }
    } else if (spec.type === 'object') {
      if (!isPlainObject(val)) {
        return { ok: false, message: `Argument "${field}" must be an object`, details: { field, expected: 'object', actual: Array.isArray(val) ? 'array' : typeof val } }
      }
    } else if (spec.type === 'array') {
      if (!Array.isArray(val)) {
        return { ok: false, message: `Argument "${field}" must be an array`, details: { field, expected: 'array', actual: typeof val } }
      }
    } else if (spec.type === 'enum') {
      if (spec.values.indexOf(val) === -1) {
        return {
          ok: false,
          message: `Argument "${field}" must be one of ${spec.values.join(', ')}`,
          details: { field, expected: spec.values, actual: val }
        }
      }
    }
  }
  return { ok: true, args }
}

const MAX_UNDO = 30
const COALESCE_WINDOW_MS = 1000

const REVERSIBLE_COMMANDS = {
  'workspace.create': true,
  'workspace.switch': true,
  'workspace.rename': true,
  'workspace.setIcon': true,
  'workspace.reset': true,
  'desk.applyRecipe': true,
  'entity.open': true,
  'pane.split': true,
  'pane.close': true,
  'pane.toggleFullscreen': true,
  'pane.toggleGroup': true,
  'pane.ungroupPane': true,
  'pane.leaveGroup': true,
  'tab.new': true,
  'tab.close': true,
  'tab.reopenClosed': true,
  'tab.switch': true,
  'tab.move': true,
  'tab.toggleFullscreen': true,
  'tab.togglePin': true,
  'settings.patch': true,
  'shortcuts.set': true,
  'shortcuts.reset': true,
  'formula.set': true,
  'formula.reset': true,
  'stage.applySnapshot': true
}

export function createStageCommandBus(host) {
  let reqSeq = 0
  let revision = 0
  let txnSeq = 0
  const auditLog = []
  const undoStack = []
  const redoStack = []
  const changeListeners = new Set()

  const readSheetFn = host.readSheet ?? defaultReadSheet
  const setFormulaFn = host.setFormula ?? defaultSetFormula
  const resetFormulasFn = host.resetFormulas ?? defaultResetFormulas
  const validateFormulaFn = host.validateFormula ?? defaultValidateFormula
  const problems = host.problems ?? null
  const trellis = host.trellis ?? null

  function notifyChange() {
    changeListeners.forEach((fn) => {
      try {
        fn({ revision, undoCount: undoStack.length, redoCount: redoStack.length })
      } catch {
        /* isolate listener errors */
      }
    })
  }

  function summarizeEntry(entry) {
    return {
      transactionId: entry.transactionId,
      command: entry.command,
      title: entry.title,
      actor: entry.actor,
      origin: entry.origin,
      revision: entry.revision,
      at: entry.at
    }
  }

  function getHistory(limit = 20) {
    const cap = Number.isInteger(limit) && limit > 0 ? limit : 20
    const undo = []
    for (let i = undoStack.length - 1; i >= 0 && undo.length < cap; i--) {
      undo.push(summarizeEntry(undoStack[i]))
    }
    const redo = []
    for (let i = redoStack.length - 1; i >= 0 && redo.length < cap; i--) {
      redo.push(summarizeEntry(redoStack[i]))
    }
    return {
      revision,
      undoCount: undoStack.length,
      redoCount: redoStack.length,
      undo,
      redo
    }
  }

  function captureReversibleState() {
    const stage = typeof host.getSnapshot === 'function' ? cloneJson(host.getSnapshot()) : null
    const settings = typeof host.getSettings === 'function' ? cloneJson(host.getSettings()) : null
    const shortcuts =
      settings && isPlainObject(settings.shortcutOverrides) ? cloneJson(settings.shortcutOverrides) : {}
    const sheet = readSheetFn()
    const formulas =
      sheet && sheet.ok && sheet.sheet && isPlainObject(sheet.sheet.overrides)
        ? cloneJson(sheet.sheet.overrides)
        : {}
    return { stage, settings, shortcuts, formulas }
  }

  function restoreReversibleState(currentBundle, targetBundle) {
    if (!targetBundle) return
    const curStage = currentBundle ? JSON.stringify(currentBundle.stage) : ''
    const tgtStage = JSON.stringify(targetBundle.stage)
    if (
      curStage !== tgtStage &&
      typeof host.applySnapshot === 'function' &&
      isPlainObject(targetBundle.stage) &&
      Array.isArray(targetBundle.stage.desks) &&
      targetBundle.stage.desks.length > 0
    ) {
      host.applySnapshot(cloneJson(targetBundle.stage))
    }

    const curSettings = currentBundle ? JSON.stringify(currentBundle.settings) : ''
    const tgtSettings = JSON.stringify(targetBundle.settings)
    if (
      curSettings !== tgtSettings &&
      typeof host.applySettings === 'function' &&
      isPlainObject(targetBundle.settings)
    ) {
      const nextSettings = cloneJson(targetBundle.settings)
      host.applySettings(nextSettings, Object.keys(nextSettings))
    }

    const curShortcuts = currentBundle ? JSON.stringify(currentBundle.shortcuts) : ''
    const tgtShortcuts = JSON.stringify(targetBundle.shortcuts)
    if (
      curShortcuts !== tgtShortcuts &&
      typeof host.setShortcutOverrides === 'function' &&
      isPlainObject(targetBundle.shortcuts)
    ) {
      host.setShortcutOverrides(cloneJson(targetBundle.shortcuts))
    }

    const curFormulas = currentBundle ? JSON.stringify(currentBundle.formulas) : ''
    const tgtFormulas = JSON.stringify(targetBundle.formulas)
    if (curFormulas !== tgtFormulas) {
      resetFormulasFn()
      if (isPlainObject(targetBundle.formulas)) {
        const fKeys = Object.keys(targetBundle.formulas)
        for (let i = 0; i < fKeys.length; i++) {
          setFormulaFn(fKeys[i], targetBundle.formulas[fKeys[i]])
        }
      }
    }
  }

  function reportProblem(entry) {
    if (problems && typeof problems.report === 'function') problems.report(entry)
  }

  function clearProblemSource(source, entityId = null) {
    if (problems && typeof problems.clearSource === 'function') problems.clearSource(source, entityId)
  }

  function makeMeta(command, opts, requestId) {
    return {
      schema: 1,
      command,
      actor: opts.actor ?? 'agent',
      origin: opts.origin ?? 'devtools',
      dryRun: Boolean(opts.dryRun),
      requestId,
      revision
    }
  }

  function recordAudit(meta, ok, errorCode) {
    auditLog.push({
      requestId: meta.requestId,
      command: meta.command,
      actor: meta.actor,
      origin: meta.origin,
      dryRun: meta.dryRun,
      revision: meta.revision,
      ok,
      errorCode: errorCode ?? null,
      at: Date.now()
    })
    if (auditLog.length > MAX_AUDIT) {
      auditLog.splice(0, auditLog.length - MAX_AUDIT)
    }
  }

  function okResult(data, meta) {
    recordAudit(meta, true, null)
    return { ok: true, data, meta }
  }

  function errResult(code, message, details, meta) {
    recordAudit(meta, false, code)
    return { ok: false, error: { code, message, details: details ?? {} }, meta }
  }

  function listCommands() {
    const list = cloneJson(STAGE_COMMAND_DESCRIPTORS)
    for (let i = 0; i < list.length; i++) {
      if (PALETTE_COMMAND_IDS.has(list[i].id)) list[i].palette = true
    }
    return list
  }

  function getSnapshot() {
    const base = typeof host.getSnapshot === 'function' ? host.getSnapshot() : {}
    const settings = typeof host.getSettings === 'function' ? snapshotFullSettings(host.getSettings()) : {}
    const shortcuts = resolveKeymap(settings.shortcutOverrides).entries
    const sheet = readSheetFn()
    const formulaRevision = sheet?.ok ? sheet.sheet.revision : 0
    return cloneJson({
      ...base,
      settings,
      shortcuts,
      formulaRevision,
      stageRevision: revision
    })
  }

  function getAuditLog() {
    return cloneJson(auditLog)
  }

  function runCommand(command, rawArgs = {}, rawOpts = {}) {
    const opts = isPlainObject(rawOpts) ? rawOpts : {}
    const dryRun = Boolean(opts.dryRun)
    const requestId = `req_${++reqSeq}`
    const meta = makeMeta(command, { ...opts, dryRun }, requestId)

    const desc = typeof command === 'string' ? DESCRIPTOR_BY_ID[command] : null
    if (!desc) {
      return errResult('unknownCommand', `Unknown stage command "${String(command)}"`, { command }, meta)
    }

    const validated = validateArgs(desc, rawArgs)
    if (!validated.ok) {
      return errResult('invalidArgs', validated.message, validated.details, meta)
    }
    const args = validated.args

    if (desc.mutating) {
      const expected = opts.expectedRevision !== undefined ? opts.expectedRevision : args.expectedRevision
      if (expected !== undefined) {
        if (!Number.isInteger(expected)) {
          return errResult(
            'invalidArgs',
            'Argument "expectedRevision" must be an integer',
            { field: 'expectedRevision', expected: 'integer', actual: typeof expected },
            meta
          )
        }
        if (expected !== revision) {
          return errResult(
            'conflict',
            `Revision conflict: expected ${expected}, current ${revision}`,
            { expectedRevision: expected, revision },
            meta
          )
        }
      }
    }

    const isReversible = Boolean(desc.mutating && !dryRun && REVERSIBLE_COMMANDS[command])
    const beforeBundle = isReversible ? captureReversibleState() : null

    function commitOk(data) {
      if (desc.mutating && !dryRun) {
        revision += 1
        meta.revision = revision
        if (isReversible && beforeBundle) {
          const afterBundle = captureReversibleState()
          if (JSON.stringify(beforeBundle) !== JSON.stringify(afterBundle)) {
            const now = Date.now()
            const top = undoStack[undoStack.length - 1]
            if (
              opts.coalesceKey &&
              top &&
              top.coalesceKey === opts.coalesceKey &&
              now - top.at <= COALESCE_WINDOW_MS
            ) {
              top.after = afterBundle
              top.at = now
              top.revision = revision
            } else {
              undoStack.push({
                transactionId: `txn_${++txnSeq}`,
                command,
                title: desc.title,
                actor: meta.actor,
                origin: meta.origin,
                coalesceKey: opts.coalesceKey ?? null,
                revision,
                at: now,
                before: beforeBundle,
                after: afterBundle
              })
              if (undoStack.length > MAX_UNDO) {
                undoStack.splice(0, undoStack.length - MAX_UNDO)
              }
            }
            redoStack.length = 0
          }
        }
        notifyChange()
      }
      return okResult(data, meta)
    }

    const activeTabApi = () => {
      const pOpen = typeof host.isPinOpen === 'function' ? host.isPinOpen() : false
      const pinApi = typeof host.getPinStageApi === 'function' ? host.getPinStageApi() : null
      if (pOpen && pinApi) return pinApi
      return typeof host.getStageApi === 'function' ? host.getStageApi() : null
    }

    try {
      switch (command) {
        case 'workspace.create': {
          const iconChoices = typeof host.getIconChoices === 'function' ? host.getIconChoices() : []
          if (args.icon !== undefined && iconChoices.length > 0 && iconChoices.indexOf(args.icon) === -1) {
            return errResult('invalidArgs', `Unknown workspace icon "${args.icon}"`, { field: 'icon', actual: args.icon }, meta)
          }
          if (dryRun) {
            return okResult({ dryRun: true, name: args.name ?? null, icon: args.icon ?? null }, meta)
          }
          const created = host.createWorkspace?.(args.name, args.icon)
          return commitOk(created ?? { created: true })
        }
        case 'workspace.switch': {
          const count = typeof host.getDeskCount === 'function' ? host.getDeskCount() : 0
          const active = typeof host.getActiveDesk === 'function' ? host.getActiveDesk() : 0
          let target = active
          if (args.index !== undefined) target = Math.trunc(args.index)
          else if (args.delta !== undefined) target = active + Math.trunc(args.delta)
          else return errResult('invalidArgs', 'workspace.switch requires index or delta', { field: 'index' }, meta)
          if (count > 0 && (target < 0 || target >= count)) {
            return errResult('outOfRange', `Workspace index ${target} out of range (0..${count - 1})`, { index: target, count }, meta)
          }
          if (dryRun) return okResult({ dryRun: true, targetIndex: target }, meta)
          host.switchDesk?.(target, meta.origin === 'keyboard' ? 'keyboard' : 'pointer')
          return commitOk({ activeDesk: target })
        }
        case 'workspace.rename': {
          if (dryRun) return okResult({ dryRun: true, name: args.name, index: args.index ?? null }, meta)
          host.renameWorkspace?.(args.name, args.index)
          return commitOk({ name: args.name, index: args.index ?? (host.getActiveDesk?.() ?? 0) })
        }
        case 'workspace.setIcon': {
          const iconChoices = typeof host.getIconChoices === 'function' ? host.getIconChoices() : []
          if (iconChoices.length > 0 && iconChoices.indexOf(args.icon) === -1) {
            return errResult('invalidArgs', `Unknown workspace icon "${args.icon}"`, { field: 'icon', actual: args.icon }, meta)
          }
          if (dryRun) return okResult({ dryRun: true, icon: args.icon, index: args.index ?? null }, meta)
          host.setWorkspaceIcon?.(args.icon, args.index)
          return commitOk({ icon: args.icon, index: args.index ?? (host.getActiveDesk?.() ?? 0) })
        }
        case 'workspace.reset': {
          if (dryRun) return okResult({ dryRun: true, action: 'workspace.reset' }, meta)
          host.resetWorkspace?.()
          return commitOk({ reset: true })
        }
        case 'desk.applyRecipe': {
          const iconChoices = typeof host.getIconChoices === 'function' ? host.getIconChoices() : []
          const compiled = compileDeskRecipe(args, {
            iconChoices,
            allocId: dryRun ? undefined : host.allocId,
            computeLayoutRects: host.computeLayoutRects,
            metrics: host.metrics
          })
          if (!compiled.ok) {
            if (!dryRun) {
              reportProblem({
                source: 'stage',
                severity: 'error',
                code: 'validationFailed',
                entityId: 'desk.applyRecipe',
                path: (compiled.errors && compiled.errors[0] && compiled.errors[0].path) || 'preset',
                message: compiled.error,
                fixHint: `Use a valid preset (${DESK_RECIPE_PRESETS.join(', ')}) and valid ratios/panes.`
              })
            }
            return errResult('validationFailed', compiled.error, { errors: compiled.errors }, meta)
          }
          if (dryRun) {
            return okResult(
              {
                dryRun: true,
                preset: compiled.preset,
                paneCount: compiled.paneCount,
                tabCount: compiled.tabCount,
                createWorkspace: Boolean(args.createWorkspace)
              },
              meta
            )
          }
          clearProblemSource('stage', 'desk.applyRecipe')
          host.applyDeskRecipe?.(compiled, { createWorkspace: Boolean(args.createWorkspace) })
          return commitOk({
            applied: true,
            preset: compiled.preset,
            paneCount: compiled.paneCount,
            tabCount: compiled.tabCount,
            createWorkspace: Boolean(args.createWorkspace)
          })
        }
        case 'entity.resolve': {
          if (typeof host.resolveEntities !== 'function') {
            return errResult('notAvailable', 'Entity resolver is not available', {}, meta)
          }
          const result = host.resolveEntities(args.query ?? '', {
            surface: args.surface,
            kinds: args.kinds,
            limit: args.limit
          })
          return okResult(result, meta)
        }
        case 'entity.open': {
          const rawUri = typeof args.uri === 'string' ? args.uri.trim() : ''
          const parsed = parseEntityUri(rawUri)
          let boundUri = rawUri
          let titleFallback = rawUri
          if (parsed.ok) {
            boundUri = parsed.uri
            titleFallback = parsed.id
          } else if (!isBindableViewUri(rawUri)) {
            return errResult('invalidUri', parsed.error, { uri: rawUri }, meta)
          } else {
            const proj = resolveViewProjection(rawUri, {})
            titleFallback = proj.uri || rawUri
          }
          const action = args.action ?? 'open'
          const title = typeof args.title === 'string' && args.title.trim() ? args.title.trim() : titleFallback
          const icon = typeof args.icon === 'string' && args.icon.trim() ? args.icon.trim() : undefined
          if (dryRun) {
            return okResult({ dryRun: true, uri: boundUri, title, icon: icon ?? null, action }, meta)
          }
          if (typeof host.openEntity !== 'function') {
            return errResult('notAvailable', 'Entity host handler is not available', { uri: boundUri }, meta)
          }
          const opened = host.openEntity({ uri: boundUri, title, icon, action })
          if (opened && opened.ok === false) {
            return errResult('applyFailed', opened.error || 'Failed to open entity', { uri: boundUri }, meta)
          }
          return commitOk({
            opened: true,
            uri: boundUri,
            title,
            action,
            viewId: opened && opened.viewId ? opened.viewId : null,
            reused: Boolean(opened && opened.reused)
          })
        }
        case 'pane.split': {
          if (dryRun) return okResult({ dryRun: true, direction: args.direction ?? 'horizontal' }, meta)
          host.splitPane?.(args.direction ?? 'horizontal')
          return commitOk({ split: true, direction: args.direction ?? 'horizontal' })
        }
        case 'pane.focusDirection': {
          if (dryRun) return okResult({ dryRun: true, direction: args.direction }, meta)
          activeTabApi()?.activatePaneDirection?.(args.direction)
          return commitOk({ direction: args.direction })
        }
        case 'pane.close': {
          if (dryRun) return okResult({ dryRun: true, action: 'pane.close' }, meta)
          activeTabApi()?.closeFocusedPane?.()
          return commitOk({ closed: true })
        }
        case 'pane.toggleFullscreen': {
          if (dryRun) return okResult({ dryRun: true, action: 'pane.toggleFullscreen' }, meta)
          activeTabApi()?.togglePaneFullscreen?.()
          return commitOk({ toggled: true })
        }
        case 'pane.toggleGroup': {
          if (dryRun) return okResult({ dryRun: true, action: 'pane.toggleGroup' }, meta)
          host.groupPaneGroup?.()
          return commitOk({ grouped: true })
        }
        case 'pane.ungroupPane': {
          if (dryRun) return okResult({ dryRun: true, action: 'pane.ungroupPane' }, meta)
          host.ungroupPaneGroup?.()
          return commitOk({ ungrouped: true })
        }
        case 'pane.leaveGroup': {
          if (dryRun) return okResult({ dryRun: true, action: 'pane.leaveGroup' }, meta)
          host.leavePaneGroup?.()
          return commitOk({ left: true })
        }
        case 'tab.new': {
          if (dryRun) return okResult({ dryRun: true, action: 'tab.new' }, meta)
          activeTabApi()?.addFocusedTab?.()
          return commitOk({ created: true })
        }
        case 'tab.close': {
          if (dryRun) return okResult({ dryRun: true, action: 'tab.close' }, meta)
          activeTabApi()?.closeFocusedTab?.()
          return commitOk({ closed: true })
        }
        case 'tab.reopenClosed': {
          if (dryRun) return okResult({ dryRun: true, action: 'tab.reopenClosed' }, meta)
          host.reopenClosedTab?.()
          return commitOk({ reopened: true })
        }
        case 'tab.switch': {
          if (dryRun) return okResult({ dryRun: true, delta: args.delta }, meta)
          activeTabApi()?.switchFocusedTab?.(args.delta)
          return commitOk({ delta: args.delta })
        }
        case 'tab.move': {
          if (dryRun) return okResult({ dryRun: true, delta: args.delta }, meta)
          activeTabApi()?.moveFocusedTab?.(args.delta)
          return commitOk({ delta: args.delta })
        }
        case 'tab.toggleFullscreen': {
          if (dryRun) return okResult({ dryRun: true, action: 'tab.toggleFullscreen' }, meta)
          activeTabApi()?.toggleViewFullscreen?.()
          return commitOk({ toggled: true })
        }
        case 'tab.togglePin': {
          if (dryRun) return okResult({ dryRun: true, action: 'tab.togglePin' }, meta)
          if (host.isPinOpen?.()) host.unpinFocusedPinTab?.()
          else host.pinFocusedWorkspaceTab?.()
          return commitOk({ toggled: true })
        }
        case 'pin.toggle': {
          if (dryRun) return okResult({ dryRun: true, action: 'pin.toggle' }, meta)
          host.togglePinOpen?.()
          return commitOk({ pinOpen: Boolean(host.isPinOpen?.()) })
        }
        case 'sidebar.toggle': {
          if (dryRun) return okResult({ dryRun: true, side: args.side }, meta)
          if (args.side === 'both') host.toggleBothSidebars?.()
          else host.toggleSidebar?.(args.side)
          return commitOk({ side: args.side })
        }
        case 'lens.step': {
          if (dryRun) return okResult({ dryRun: true, delta: args.delta }, meta)
          host.stepLens?.(args.delta)
          return commitOk({ delta: args.delta })
        }
        case 'lens.select': {
          const lenses = typeof host.getLenses === 'function' ? host.getLenses() : []
          if (lenses.length > 0 && !lenses.some((l) => l.id === args.id)) {
            return errResult('notFound', `Unknown lens id "${args.id}"`, { id: args.id }, meta)
          }
          if (dryRun) return okResult({ dryRun: true, id: args.id }, meta)
          host.selectLens?.(args.id)
          return commitOk({ id: args.id })
        }
        case 'settings.open': {
          if (dryRun) return okResult({ dryRun: true, section: args.section ?? 'workspace' }, meta)
          host.openSettings?.(args.section)
          return commitOk({ open: true, section: args.section ?? 'workspace' })
        }
        case 'commandPalette.toggle': {
          const nextOpen = args.open !== undefined ? args.open : !Boolean(host.isCommandPaletteOpen?.())
          if (dryRun) return okResult({ dryRun: true, open: nextOpen }, meta)
          host.setCommandPaletteOpen?.(nextOpen)
          return commitOk({ open: nextOpen })
        }
        case 'shell.toggleZoom': {
          if (dryRun) return okResult({ dryRun: true, action: 'shell.toggleZoom' }, meta)
          host.toggleShellUiZoom?.()
          return commitOk({ toggled: true })
        }
        case 'settings.get': {
          const current = typeof host.getSettings === 'function' ? host.getSettings() : {}
          return okResult(snapshotFullSettings(current), meta)
        }
        case 'settings.patch': {
          const current = typeof host.getSettings === 'function' ? host.getSettings() : {}
          const iconChoices = typeof host.getIconChoices === 'function' ? host.getIconChoices() : []
          const result = applySettingsObject(args.patch, current, {
            iconChoices,
            strict: args.strict !== undefined ? args.strict : false
          })
          if (!result.ok) {
            if (!dryRun) {
              reportProblem({
                source: 'settings',
                severity: 'error',
                code: 'validationFailed',
                entityId: 'settings.patch',
                path: (result.errors && result.errors[0] && result.errors[0].path) || '$',
                message: result.error,
                fixHint: 'Check setting keys/ranges in SETTINGS_SCHEMA and retry settings.patch.'
              })
            }
            return errResult('validationFailed', result.error, { errors: result.errors }, meta)
          }
          if (dryRun) {
            return okResult({ dryRun: true, changedKeys: result.changedKeys, next: snapshotFullSettings(result.next) }, meta)
          }
          clearProblemSource('settings', 'settings.patch')
          host.applySettings?.(result.next, result.changedKeys)
          return commitOk({ changedKeys: result.changedKeys, settings: snapshotFullSettings(result.next) })
        }
        case 'shortcuts.list': {
          const current = typeof host.getSettings === 'function' ? host.getSettings() : {}
          return okResult(resolveKeymap(current.shortcutOverrides), meta)
        }
        case 'shortcuts.set': {
          const current = typeof host.getSettings === 'function' ? host.getSettings() : {}
          const merged = { ...(current.shortcutOverrides || {}), ...args.overrides }
          const check = validateShortcutOverrides(merged)
          if (!check.ok) {
            if (!dryRun) {
              reportProblem({
                source: 'shortcuts',
                severity: 'error',
                code: 'validationFailed',
                entityId: 'shortcutOverrides',
                path: (check.errors && check.errors[0] && check.errors[0].path) || 'shortcutOverrides',
                message: check.error,
                fixHint: 'Use a valid shortcut id and non-conflicting chord (or unbind with "").'
              })
            }
            return errResult('validationFailed', check.error, { errors: check.errors }, meta)
          }
          if (dryRun) {
            return okResult({ dryRun: true, shortcutOverrides: { ...check.normalized }, keymap: resolveKeymap(check.normalized) }, meta)
          }
          clearProblemSource('shortcuts', 'shortcutOverrides')
          host.setShortcutOverrides?.({ ...check.normalized })
          return commitOk({ shortcutOverrides: { ...check.normalized }, keymap: resolveKeymap(check.normalized) })
        }
        case 'shortcuts.reset': {
          const current = typeof host.getSettings === 'function' ? host.getSettings() : {}
          const next = args.id ? { ...(current.shortcutOverrides || {}) } : {}
          if (args.id) {
            if (!resolveKeymap({}).byId[args.id]) {
              return errResult('validationFailed', `unknown shortcut id "${args.id}"`, { id: args.id }, meta)
            }
            delete next[args.id]
          }
          if (dryRun) {
            return okResult({ dryRun: true, shortcutOverrides: next }, meta)
          }
          clearProblemSource('shortcuts', 'shortcutOverrides')
          host.setShortcutOverrides?.(next)
          return commitOk({ shortcutOverrides: next, keymap: resolveKeymap(next) })
        }
        case 'formula.read': {
          const res = readSheetFn(args.path)
          if (!res?.ok) {
            return errResult('validationFailed', res?.errors?.[0]?.error ?? 'Formula read failed', { errors: res?.errors ?? [] }, meta)
          }
          return okResult(res, meta)
        }
        case 'formula.set': {
          if (dryRun) {
            const check = validateFormulaFn(args.path, args.expression)
            if (!check?.ok) {
              return errResult('validationFailed', check?.errors?.[0]?.error ?? 'Formula validation failed', { errors: check?.errors ?? [] }, meta)
            }
            return okResult({ dryRun: true, path: check.path, expression: check.expression }, meta)
          }
          const res = setFormulaFn(args.path, args.expression)
          if (!res?.ok) {
            reportProblem({
              source: 'formula',
              severity: 'error',
              code: 'validationFailed',
              entityId: 'formula-sheet',
              path: args.path,
              message: res?.errors?.[0]?.error ?? 'Formula set failed',
              fixHint: `Fix "${args.path}" using valid kernel-fn syntax.`
            })
            return errResult('validationFailed', res?.errors?.[0]?.error ?? 'Formula set failed', { errors: res?.errors ?? [] }, meta)
          }
          clearProblemSource('formula', 'formula-sheet')
          return commitOk(res)
        }
        case 'formula.reset': {
          if (dryRun) {
            return okResult({ dryRun: true, path: args.path ?? null }, meta)
          }
          const res = resetFormulasFn(args.path)
          if (!res?.ok) {
            return errResult('validationFailed', res?.errors?.[0]?.error ?? 'Formula reset failed', { errors: res?.errors ?? [] }, meta)
          }
          clearProblemSource('formula', 'formula-sheet')
          return commitOk(res)
        }
        case 'stage.snapshot': {
          return okResult(getSnapshot(), meta)
        }
        case 'stage.applySnapshot': {
          const check = validateStageSnapshot(args.snapshot, {
            computeLayoutRects: host.computeLayoutRects,
            metrics: host.metrics
          })
          if (!check.ok) {
            if (!dryRun) {
              reportProblem({
                source: 'stage',
                severity: 'error',
                code: 'validationFailed',
                entityId: 'stage.applySnapshot',
                path: (check.errors && check.errors[0] && check.errors[0].path) || 'desks',
                message: check.error,
                fixHint: 'Fix the desk layout tree (pane tabs/activeTabIndex or split direction/views/splitPoints).'
              })
            }
            return errResult('validationFailed', check.error, { errors: check.errors }, meta)
          }
          if (dryRun) {
            return okResult({ dryRun: true, deskCount: check.snapshot.desks.length, activeDesk: check.snapshot.activeDesk }, meta)
          }
          clearProblemSource('stage', 'stage.applySnapshot')
          host.applySnapshot?.(check.snapshot)
          return commitOk({ applied: true, deskCount: check.snapshot.desks.length, activeDesk: check.snapshot.activeDesk })
        }
        case 'stage.undo': {
          if (undoStack.length === 0) {
            return errResult('emptyStack', 'Nothing to undo', {}, meta)
          }
          const top = undoStack[undoStack.length - 1]
          if (dryRun) {
            return okResult({ dryRun: true, transactionId: top.transactionId, command: top.command }, meta)
          }
          undoStack.pop()
          const current = captureReversibleState()
          restoreReversibleState(current, top.before)
          redoStack.push(top)
          revision += 1
          meta.revision = revision
          notifyChange()
          return okResult(
            {
              undone: true,
              transactionId: top.transactionId,
              command: top.command,
              undoCount: undoStack.length,
              redoCount: redoStack.length
            },
            meta
          )
        }
        case 'stage.redo': {
          if (redoStack.length === 0) {
            return errResult('emptyStack', 'Nothing to redo', {}, meta)
          }
          const top = redoStack[redoStack.length - 1]
          if (dryRun) {
            return okResult({ dryRun: true, transactionId: top.transactionId, command: top.command }, meta)
          }
          redoStack.pop()
          const current = captureReversibleState()
          restoreReversibleState(current, top.after)
          undoStack.push(top)
          revision += 1
          meta.revision = revision
          notifyChange()
          return okResult(
            {
              redone: true,
              transactionId: top.transactionId,
              command: top.command,
              undoCount: undoStack.length,
              redoCount: redoStack.length
            },
            meta
          )
        }
        case 'stage.history': {
          return okResult(getHistory(args.limit ?? 20), meta)
        }
        case 'problems.list': {
          return okResult(problems ? problems.list() : [], meta)
        }
        case 'problems.clear': {
          if (dryRun) {
            return okResult({ dryRun: true, id: args.id ?? null, source: args.source ?? null }, meta)
          }
          if (!problems) return commitOk({ cleared: 0 })
          if (args.id) {
            const ok = problems.clear(args.id)
            return commitOk({ cleared: ok ? 1 : 0 })
          }
          if (args.source) {
            return commitOk({ cleared: problems.clearSource(args.source) })
          }
          return commitOk({ cleared: problems.clearAll() })
        }
        case 'problems.toggle': {
          const nextOpen = args.open !== undefined ? args.open : !Boolean(host.isProblemsOpen?.())
          if (dryRun) return okResult({ dryRun: true, open: nextOpen }, meta)
          host.setProblemsOpen?.(nextOpen)
          return commitOk({ open: nextOpen })
        }
        case 'trellis.status': {
          return okResult(
            trellis ? trellis.getStatus() : { connected: false, url: null, profile: 'default', lane: null, lastSyncAt: null, lastError: null, pendingWrites: 0 },
            meta
          )
        }
        case 'trellis.connect': {
          if (!trellis) {
            return errResult('notAvailable', 'Trellis sync controller is not available', {}, meta)
          }
          if (dryRun) {
            return okResult({ dryRun: true, url: args.url, profile: args.profile ?? 'default', lane: args.lane ?? null }, meta)
          }
          const conn = trellis.connect({
            url: args.url,
            apiKey: args.apiKey,
            lane: args.lane,
            profile: args.profile,
            pollMs: args.pollMs,
            stream: args.stream,
            streamUrl: args.streamUrl
          })
          if (!conn.ok) {
            return errResult('invalidArgs', conn.error || 'Failed to connect Trellis Hub', { url: args.url }, meta)
          }
          void trellis.pull()
          return commitOk({ connected: true, syncing: true, status: conn.status })
        }
        case 'trellis.disconnect': {
          if (!trellis) {
            return errResult('notAvailable', 'Trellis sync controller is not available', {}, meta)
          }
          if (dryRun) return okResult({ dryRun: true, action: 'trellis.disconnect' }, meta)
          const res = trellis.disconnect()
          return commitOk({ connected: false, status: res.status })
        }
        case 'trellis.sync': {
          if (!trellis) {
            return errResult('notAvailable', 'Trellis sync controller is not available', {}, meta)
          }
          const dir = args.direction ?? 'both'
          if (dryRun) return okResult({ dryRun: true, direction: dir }, meta)
          const st = trellis.getStatus()
          if (!st.connected) {
            return errResult('notConnected', 'Not connected to a Trellis Hub', {}, meta)
          }
          void trellis.syncNow(dir)
          return commitOk({ syncStarted: true, direction: dir, status: st })
        }
        default:
          return errResult('unknownCommand', `Unhandled command "${command}"`, { command }, meta)
      }
    } catch (err) {
      return errResult('internalError', err instanceof Error ? err.message : String(err), {}, meta)
    }
  }

  async function trellisSync(direction = 'both') {
    if (!trellis) {
      return { ok: false, error: 'Trellis sync controller is not available' }
    }
    return trellis.syncNow(direction)
  }

  return {
    listCommands,
    getSnapshot,
    runCommand,
    getAuditLog,
    getRevision: () => revision,
    getHistory,
    subscribe: (fn) => {
      if (typeof fn !== 'function') return () => {}
      changeListeners.add(fn)
      return () => changeListeners.delete(fn)
    },
    trellisSync
  }
}
