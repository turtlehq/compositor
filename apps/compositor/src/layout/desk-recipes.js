// Declarative desk layout recipe compiler for Horizon Compositor (TRL-58).
// Compiles high-level presets (single, split, coding, tri-column, grid-2x2) into
// validated LayoutConfig trees + viewTitles/viewIcons without hand-authoring nested IDs.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

export const DESK_RECIPE_PRESETS = ['single', 'split', 'coding', 'tri-column', 'grid-2x2']

const DEFAULT_PANES = {
  single: [{ title: 'Main', icon: 'file' }],
  split: [
    { title: 'Editor', icon: 'code' },
    { title: 'Preview', icon: 'file' }
  ],
  coding: [
    { title: 'Files', icon: 'folder' },
    { title: 'Editor', icon: 'code', tabs: [{ title: 'Editor', icon: 'code' }, { title: 'Diff', icon: 'file' }] },
    { title: 'Terminal', icon: 'terminal', uri: 'terminal://workspace' }
  ],
  'tri-column': [
    { title: 'Left', icon: 'folder' },
    { title: 'Center', icon: 'code' },
    { title: 'Right', icon: 'file' }
  ],
  'grid-2x2': [
    { title: 'Top Left', icon: 'code' },
    { title: 'Bottom Left', icon: 'terminal' },
    { title: 'Top Right', icon: 'file' },
    { title: 'Bottom Right', icon: 'layers' }
  ]
}

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function validateRatios(ratios, expectedLen, errors) {
  if (ratios === undefined) return null
  if (!Array.isArray(ratios) || ratios.length !== expectedLen) {
    errors.push({
      path: 'ratios',
      message: `ratios must be an array of ${expectedLen} number(s) between 0.1 and 0.9`
    })
    return null
  }
  const out = []
  let prev = 0
  for (let i = 0; i < ratios.length; i++) {
    const r = ratios[i]
    if (typeof r !== 'number' || !Number.isFinite(r) || r <= 0.1 || r >= 0.9 || r <= prev) {
      errors.push({
        path: `ratios[${i}]`,
        message: 'ratios must be strictly increasing finite numbers between 0.1 and 0.9'
      })
      return null
    }
    prev = r
    out.push(r)
  }
  return out
}

function buildPaneSpec(spec, index, allocId, viewTitles, viewIcons, viewUris) {
  const paneId = allocId('p')
  const rawTabs = Array.isArray(spec && spec.tabs) && spec.tabs.length > 0 ? spec.tabs : [spec]
  const tabs = []
  for (let i = 0; i < rawTabs.length; i++) {
    const t = rawTabs[i]
    const vid = allocId('v')
    let title = `Pane ${index + 1}`
    let icon = 'file'
    if (typeof t === 'string' && t.trim()) {
      title = t.trim()
    } else if (isPlainObject(t)) {
      if (typeof t.title === 'string' && t.title.trim()) title = t.title.trim()
      if (typeof t.icon === 'string' && t.icon.trim()) icon = t.icon.trim()
      if (typeof t.uri === 'string' && t.uri.trim()) viewUris[vid] = t.uri.trim()
    }
    viewTitles[vid] = title
    viewIcons[vid] = icon
    tabs.push(vid)
  }
  return { id: paneId, tabs, activeTabIndex: 0 }
}

export function compileDeskRecipe(recipe, opts = {}) {
  if (!isPlainObject(recipe)) {
    const msg = 'Desk recipe must be an object'
    return { ok: false, error: msg, errors: [{ path: '$', message: msg }] }
  }
  const errors = []
  const preset = recipe.preset
  if (typeof preset !== 'string' || DESK_RECIPE_PRESETS.indexOf(preset) === -1) {
    errors.push({
      path: 'preset',
      message: `preset must be one of ${DESK_RECIPE_PRESETS.join(', ')}`
    })
  }
  if (recipe.name !== undefined && typeof recipe.name !== 'string') {
    errors.push({ path: 'name', message: 'name must be a string' })
  }
  const iconChoices = Array.isArray(opts.iconChoices) ? opts.iconChoices : []
  if (recipe.icon !== undefined) {
    if (typeof recipe.icon !== 'string' || (iconChoices.length > 0 && iconChoices.indexOf(recipe.icon) === -1)) {
      errors.push({ path: 'icon', message: `Unknown workspace icon "${String(recipe.icon)}"` })
    }
  }
  if (recipe.panes !== undefined && !Array.isArray(recipe.panes)) {
    errors.push({ path: 'panes', message: 'panes must be an array' })
  }
  if (errors.length > 0) {
    return { ok: false, error: errors[0].message, errors }
  }

  let localSeq = 0
  const allocId =
    typeof opts.allocId === 'function'
      ? opts.allocId
      : (prefix) => `${prefix}-r-${++localSeq}`

  const defaults = DEFAULT_PANES[preset]
  const inputPanes = Array.isArray(recipe.panes) && recipe.panes.length > 0 ? recipe.panes : defaults
  const viewTitles = {}
  const viewIcons = {}
  const viewUris = {}

  function paneAt(i) {
    const spec = inputPanes[i] ?? defaults[i] ?? { title: `Pane ${i + 1}`, icon: 'file' }
    return buildPaneSpec(spec, i, allocId, viewTitles, viewIcons, viewUris)
  }

  let root = null
  if (preset === 'single') {
    root = paneAt(0)
  } else if (preset === 'split') {
    const r = validateRatios(recipe.ratios, 1, errors) || [0.5]
    root = { direction: 'horizontal', splitPoints: r, views: [paneAt(0), paneAt(1)] }
  } else if (preset === 'coding') {
    const hasAgent = inputPanes.length >= 4
    const outerSplit = hasAgent
      ? validateRatios(recipe.ratios, 2, errors) || [0.24, 0.74]
      : validateRatios(recipe.ratios, 1, errors) || [0.26]
    const centerStack = {
      direction: 'vertical',
      splitPoints: [0.68],
      views: [paneAt(1), paneAt(2)]
    }
    root = {
      direction: 'horizontal',
      splitPoints: outerSplit,
      views: hasAgent ? [paneAt(0), centerStack, paneAt(3)] : [paneAt(0), centerStack]
    }
  } else if (preset === 'tri-column') {
    const r = validateRatios(recipe.ratios, 2, errors) || [0.33, 0.67]
    root = { direction: 'horizontal', splitPoints: r, views: [paneAt(0), paneAt(1), paneAt(2)] }
  } else if (preset === 'grid-2x2') {
    const r = validateRatios(recipe.ratios, 1, errors) || [0.5]
    root = {
      direction: 'horizontal',
      splitPoints: r,
      views: [
        { direction: 'vertical', splitPoints: [0.5], views: [paneAt(0), paneAt(1)] },
        { direction: 'vertical', splitPoints: [0.5], views: [paneAt(2), paneAt(3)] }
      ]
    }
  }

  if (errors.length > 0) {
    return { ok: false, error: errors[0].message, errors }
  }

  if (typeof opts.computeLayoutRects === 'function') {
    try {
      const solved = opts.computeLayoutRects(root, { width: 1024, height: 620 }, opts.metrics)
      if (!solved || !Array.isArray(solved.paneList) || solved.paneList.length === 0) {
        const msg = `Desk recipe "${preset}" solved to zero panes`
        return { ok: false, error: msg, errors: [{ path: 'preset', message: msg }] }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { ok: false, error: msg, errors: [{ path: 'preset', message: msg }] }
    }
  }

  const tabCount = Object.keys(viewTitles).length
  const paneCount = preset === 'single' ? 1 : preset === 'split' ? 2 : preset === 'coding' ? (inputPanes.length >= 4 ? 4 : 3) : preset === 'tri-column' ? 3 : 4

  return {
    ok: true,
    preset,
    name: recipe.name !== undefined ? recipe.name : null,
    icon: recipe.icon !== undefined ? recipe.icon : null,
    config: { root },
    viewTitles,
    viewIcons,
    viewUris,
    paneCount,
    tabCount
  }
}
