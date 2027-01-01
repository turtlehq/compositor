// Horizon runtime formula sheet v1: source defaults, live overrides, compile-on-apply.
// Qt keeps overrides in session memory. Web persists under STORAGE_KEY, separate from settings.
import {
  MOTION_REGISTRY_V2,
  createExpressionCompiler
} from '@turtle/formula-motion'

export const SHEET_VERSION = 1
export const SHEET_DIALECT = 'kernel-fn'
export const STORAGE_KEY = 'horizon-formula-sheet:v1'
export const MAX_EXPRESSION_LENGTH = 400

const SAMPLE_TS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]
const ENDPOINT_EPS = 1e-9

export const CURVE_ALIASES = {
  tab: 'snappy',
  easeTab: 'snappy',
  snappy: 'snappy',
  layout: 'outExpo',
  easeLayout: 'outExpo',
  outExpo: 'outExpo',
  expo: 'outExpo',
  easeOutExpo: 'easeOutExpo',
  easeOutCirc: 'easeOutCirc',
  softEaseOut: 'softEaseOut',
  easeOutQuint: 'easeOutQuint',
  easeInOutCubic: 'easeInOutCubic',
  quick: 'quick',
  pinMorph: 'pinMorph',
  easePinMorph: 'pinMorph',
  wheel: 'wheel',
  wheelEase: 'wheel'
}

export const CURVE_DEFAULTS = {
  snappy: '$bezier($t, 0.2, 0, 0, 1)',
  outExpo: '$bezier($t, 0.16, 1, 0.3, 1)',
  softEaseOut: '$bezier($t, 0.25, 1, 0.5, 1)',
  easeOutQuint: '$bezier($t, 0.23, 1, 0.32, 1)',
  easeInOutCubic: '$bezier($t, 0.65, 0.05, 0.36, 1)',
  quick: '$bezier($t, 0.15, 0, 0.1, 1)',
  easeOutCirc:
    '$if($lte($t, 0), 0, $if($gte($t, 1), 1, $sqrt($sub(1, $mul($sub($t, 1), $sub($t, 1))))))',
  easeOutExpo:
    '$if($gt($t, 0), $if($gte($t, 1), 1, $sub(1, $pow(2, $mul(-10, $t)))), 0)',
  pinMorph: '$max(0, $min(1, $sub(1, $pow($sub(1, $max(0, $min(1, $t))), 4))))',
  wheel: '$bezier($t, 0.42, 0, 0.58, 1)'
}

export const TREE_DEFAULTS = {
  tabsMove: { durationMs: '$tabGeometryMs' },
  tabs: { durationMs: '$tabGeometryMs', hoverMs: '$hoverMs' }
}

const TREE_PATHS = {
  'tree.tabsMove.durationMs': { leaf: 'tabsMove', field: 'durationMs', min: 0 },
  'tree.tabs.durationMs': { leaf: 'tabs', field: 'durationMs', min: 0 },
  'tree.tabs.hoverMs': { leaf: 'tabs', field: 'hoverMs', min: 0 }
}

export const GEOMETRY_DEFAULTS = {
  radiusLayer1: '16',
  radiusLayer2: '10',
  radius: '4',
  gap: '6',
  pad: '6',
  tabGap: '4',
  tabHeight: '24',
  toolbarHeight: '28',
  borderWidth: '1',
  panePadding: '$pad',
  outerPadding: '$pad',
  headerGap: '$gap',
  tabBarHeight: '$tabHeight',
  wellRadius: '$max(0, $sub($radiusLayer2, $panePadding))'
}

const GEOMETRY_BASE_KEYS = [
  'radiusLayer1',
  'radiusLayer2',
  'radius',
  'gap',
  'pad',
  'tabGap',
  'tabHeight',
  'toolbarHeight',
  'borderWidth'
]

const GEOMETRY_DERIVED_KEYS = [
  'panePadding',
  'outerPadding',
  'headerGap',
  'tabBarHeight',
  'wellRadius'
]

const GEOMETRY_PATHS = {
  'geometry.radiusLayer1': { key: 'radiusLayer1', min: 0, max: 48 },
  'geometry.radiusLayer2': { key: 'radiusLayer2', min: 0, max: 32 },
  'geometry.radius': { key: 'radius', min: 0, max: 24 },
  'geometry.gap': { key: 'gap', min: 0, max: 32 },
  'geometry.pad': { key: 'pad', min: 0, max: 32 },
  'geometry.tabGap': { key: 'tabGap', min: 0, max: 16 },
  'geometry.tabHeight': { key: 'tabHeight', min: 16, max: 48 },
  'geometry.toolbarHeight': { key: 'toolbarHeight', min: 20, max: 48 },
  'geometry.borderWidth': { key: 'borderWidth', min: 0, max: 4 },
  'geometry.panePadding': { key: 'panePadding', min: 0, max: 32, derived: true },
  'geometry.outerPadding': { key: 'outerPadding', min: 0, max: 32, derived: true },
  'geometry.headerGap': { key: 'headerGap', min: 0, max: 24, derived: true },
  'geometry.tabBarHeight': { key: 'tabBarHeight', min: 16, max: 48, derived: true },
  'geometry.wellRadius': { key: 'wellRadius', min: 0, max: 32, derived: true }
}

const compiler = createExpressionCompiler(MOTION_REGISTRY_V2)
const listeners = new Set()

let revision = 0
let overrides = Object.create(null)
let compiledCurves = Object.create(null)
let compiledTree = Object.create(null)
let resolvedGeometry = Object.create(null)
let lastGood = snapshotState()

function snapshotState() {
  return {
    overrides: { ...overrides },
    compiledCurves: { ...compiledCurves },
    compiledTree: { ...compiledTree },
    resolvedGeometry: { ...resolvedGeometry },
    revision
  }
}

function restoreState(saved) {
  overrides = { ...saved.overrides }
  compiledCurves = { ...saved.compiledCurves }
  compiledTree = { ...saved.compiledTree }
  resolvedGeometry = { ...saved.resolvedGeometry }
  revision = saved.revision
}

function notify() {
  for (const fn of listeners) fn(revision)
}

export function subscribeFormulaSheet(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function formulaSheetRevision() {
  return revision
}

export function canonicalCurveName(name = 'snappy') {
  if (CURVE_ALIASES[name]) return CURVE_ALIASES[name]
  if (CURVE_DEFAULTS[name]) return name
  return 'snappy'
}

function curvePath(name) {
  return `curves.${canonicalCurveName(name)}`
}

function treeKey(leaf, field) {
  return `tree.${leaf}.${field}`
}

function errorResult(errors) {
  return { ok: false, errors }
}

function pathError(path, expression, error) {
  return { path, expression, error }
}

function looksLikeKernelFn(expression) {
  const src = String(expression ?? '').trim()
  if (!src) return 'expression is empty'
  if (src.length > MAX_EXPRESSION_LENGTH) {
    return `expression exceeds ${MAX_EXPRESSION_LENGTH} characters`
  }
  if (src.includes('{') || src.includes('}')) {
    return 'only kernel-fn dialect is accepted'
  }
  return null
}

function compileExpressionSafe(path, expression) {
  const dialectError = looksLikeKernelFn(expression)
  if (dialectError) throw new Error(dialectError)
  try {
    return compiler.compile(String(expression).trim())
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : String(err))
  }
}

function sampleCurve(compiled, t) {
  const value = compiled.evaluateNumber({ record: { t } })
  if (!Number.isFinite(value)) throw new Error(`non-finite curve sample at t=${t}`)
  return value
}

function validateCurve(compiled) {
  const start = sampleCurve(compiled, 0)
  const end = sampleCurve(compiled, 1)
  if (Math.abs(start - 0) > ENDPOINT_EPS) {
    throw new Error(`curve endpoint t=0 must be 0, got ${start}`)
  }
  if (Math.abs(end - 1) > ENDPOINT_EPS) {
    throw new Error(`curve endpoint t=1 must be 1, got ${end}`)
  }
  for (const t of SAMPLE_TS) sampleCurve(compiled, t)
}

function treeContext(inputs = {}) {
  return {
    record: {
      tabGeometryMs: Number(inputs.tabGeometryMs ?? 300),
      hoverMs: Number(inputs.hoverMs ?? 140),
      durationMs: Number(inputs.durationMs ?? inputs.tabGeometryMs ?? 300)
    }
  }
}

function validateTree(compiled, min) {
  const samples = [
    treeContext({ tabGeometryMs: 300, hoverMs: 140 }),
    treeContext({ tabGeometryMs: 0, hoverMs: 0 }),
    treeContext({ tabGeometryMs: 400, hoverMs: 80 })
  ]
  for (const ctx of samples) {
    const value = compiled.evaluateNumber(ctx)
    if (!Number.isFinite(value)) throw new Error('non-finite tree value')
    if (value < min) throw new Error(`tree value must be >= ${min}, got ${value}`)
  }
}

function compileCurveTable(nextOverrides) {
  const next = Object.create(null)
  for (const name of Object.keys(CURVE_DEFAULTS)) {
    const path = `curves.${name}`
    const expression = nextOverrides[path] ?? CURVE_DEFAULTS[name]
    const compiled = compileExpressionSafe(path, expression)
    validateCurve(compiled)
    next[name] = compiled
  }
  return next
}

function compileTreeTable(nextOverrides) {
  const next = Object.create(null)
  for (const [path, spec] of Object.entries(TREE_PATHS)) {
    const expression = nextOverrides[path] ?? TREE_DEFAULTS[spec.leaf][spec.field]
    const compiled = compileExpressionSafe(path, expression)
    validateTree(compiled, spec.min)
    next[path] = compiled
  }
  return next
}

function compileGeometryTable(nextOverrides) {
  const values = Object.create(null)
  for (let i = 0; i < GEOMETRY_BASE_KEYS.length; i++) {
    const key = GEOMETRY_BASE_KEYS[i]
    const path = `geometry.${key}`
    const spec = GEOMETRY_PATHS[path]
    const expression = nextOverrides[path] ?? GEOMETRY_DEFAULTS[key]
    const compiled = compileExpressionSafe(path, expression)
    const value = compiled.evaluateNumber({ record: {} })
    if (!Number.isFinite(value)) throw new Error(`non-finite geometry value at ${path}`)
    if (value < spec.min || value > spec.max) {
      throw new Error(`geometry value at ${path} must be between ${spec.min} and ${spec.max}, got ${value}`)
    }
    values[key] = value
  }
  for (let i = 0; i < GEOMETRY_DERIVED_KEYS.length; i++) {
    const key = GEOMETRY_DERIVED_KEYS[i]
    const path = `geometry.${key}`
    const spec = GEOMETRY_PATHS[path]
    const expression = nextOverrides[path] ?? GEOMETRY_DEFAULTS[key]
    const compiled = compileExpressionSafe(path, expression)
    const value = compiled.evaluateNumber({ record: values })
    if (!Number.isFinite(value)) throw new Error(`non-finite geometry value at ${path}`)
    if (value < spec.min || value > spec.max) {
      throw new Error(`geometry value at ${path} must be between ${spec.min} and ${spec.max}, got ${value}`)
    }
    values[key] = value
  }
  return values
}

function applyCompiled(nextOverrides) {
  const nextCurves = compileCurveTable(nextOverrides)
  const nextTree = compileTreeTable(nextOverrides)
  const nextGeometry = compileGeometryTable(nextOverrides)
  overrides = { ...nextOverrides }
  compiledCurves = nextCurves
  compiledTree = nextTree
  resolvedGeometry = nextGeometry
}

function persistOverrides() {
  const storage = runtimeStorage()
  if (!storage) return
  try {
    if (Object.keys(overrides).length === 0) storage.removeItem(STORAGE_KEY)
    else {
      storage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: SHEET_VERSION,
          dialect: SHEET_DIALECT,
          overrides
        })
      )
    }
  } catch {
    // Storage can throw in private mode; session state still holds.
  }
}

function runtimeStorage() {
  try {
    // Web persists overrides in localStorage. Qt has no localStorage and stays
    // session-only in memory; never fall back to QtCore.Settings here.
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage
    return null
  } catch {
    return null
  }
}

function knownPath(path) {
  if (typeof path !== 'string') return false
  if (path.startsWith('curves.')) {
    const name = path.slice('curves.'.length)
    return Boolean(CURVE_DEFAULTS[canonicalCurveName(name)] && (CURVE_DEFAULTS[name] || CURVE_ALIASES[name]))
  }
  if (GEOMETRY_PATHS[path]) return true
  return Boolean(TREE_PATHS[path])
}

function canonicalPath(path) {
  if (path.startsWith('curves.')) return curvePath(path.slice('curves.'.length))
  return path
}

function effectiveExpression(path) {
  const canonical = canonicalPath(path)
  if (overrides[canonical]) return overrides[canonical]
  if (canonical.startsWith('curves.')) return CURVE_DEFAULTS[canonical.slice('curves.'.length)]
  if (GEOMETRY_PATHS[canonical]) return GEOMETRY_DEFAULTS[GEOMETRY_PATHS[canonical].key]
  const spec = TREE_PATHS[canonical]
  return TREE_DEFAULTS[spec.leaf][spec.field]
}

function bootCompile() {
  applyCompiled(Object.create(null))
  lastGood = snapshotState()
}

function hydrateFromStorage() {
  const storage = runtimeStorage()
  if (!storage) return
  let raw
  try {
    raw = storage.getItem(STORAGE_KEY)
  } catch {
    return
  }
  if (!raw) return
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== SHEET_VERSION || parsed.dialect !== SHEET_DIALECT) {
      storage.removeItem(STORAGE_KEY)
      return
    }
    const incoming = parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {}
    const next = Object.create(null)
    for (const [path, expression] of Object.entries(incoming)) {
      if (!knownPath(path)) continue
      next[canonicalPath(path)] = String(expression)
    }
    applyCompiled(next)
    lastGood = snapshotState()
  } catch {
    try {
      storage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
    bootCompile()
  }
}

bootCompile()
hydrateFromStorage()

export function sampleNamedCurve(name, t) {
  const canonical = canonicalCurveName(name)
  const compiled = compiledCurves[canonical] || compiledCurves.snappy
  const x = Number(t)
  if (!Number.isFinite(x)) return 0
  return sampleCurve(compiled, x)
}

export function curveFn(name = 'snappy') {
  const canonical = canonicalCurveName(name)
  return (t) => sampleNamedCurve(canonical, t)
}

export function easeTab(t) {
  return sampleNamedCurve('snappy', t)
}

export function easeLayout(t) {
  return sampleNamedCurve('outExpo', t)
}

export function easeOutExpo(t) {
  return sampleNamedCurve('easeOutExpo', t)
}

export function evaluateTreeField(leaf, field, inputs = {}) {
  const path = treeKey(leaf, field)
  const compiled = compiledTree[path]
  if (!compiled) return null
  const value = compiled.evaluateNumber(treeContext(inputs))
  return Number.isFinite(value) ? value : null
}

export function treeOverrideActive(leaf, field) {
  return Boolean(overrides[treeKey(leaf, field)])
}

function layerFor(path) {
  return overrides[canonicalPath(path)] ? 'override' : 'source'
}

export function resolveGeometryTokens() {
  const g = resolvedGeometry
  const radiusLayer1 = Number.isFinite(g.radiusLayer1) ? g.radiusLayer1 : 16
  const radiusLayer2 = Number.isFinite(g.radiusLayer2) ? g.radiusLayer2 : 10
  const radius = Number.isFinite(g.radius) ? g.radius : 4
  const gap = Number.isFinite(g.gap) ? g.gap : 6
  const pad = Number.isFinite(g.pad) ? g.pad : 6
  const panePadding = Number.isFinite(g.panePadding) ? g.panePadding : pad
  const outerPadding = Number.isFinite(g.outerPadding) ? g.outerPadding : pad
  const headerGap = Number.isFinite(g.headerGap) ? g.headerGap : gap
  const tabGap = Number.isFinite(g.tabGap) ? g.tabGap : 4
  const tabHeight = Number.isFinite(g.tabHeight) ? g.tabHeight : 24
  const tabBarHeight = Number.isFinite(g.tabBarHeight) ? g.tabBarHeight : tabHeight
  const toolbarHeight = Number.isFinite(g.toolbarHeight) ? g.toolbarHeight : 28
  const borderWidth = Number.isFinite(g.borderWidth) ? g.borderWidth : 1
  const wellRadius = Number.isFinite(g.wellRadius) ? g.wellRadius : Math.max(0, radiusLayer2 - panePadding)
  return {
    pad,
    gap,
    outerPadding,
    panePadding,
    borderWidth,
    tabBarHeight,
    toolbarHeight,
    headerGap,
    tabGap,
    tabHeight,
    tabMaxWidth: 168,
    radius,
    wellRadius,
    radiusLayer2,
    radiusLayer1,
    minPaneW: 180,
    minPaneH: 120,
    groupMinW: 140,
    groupMinH: 96,
    resizerHitSize: 12,
    cssVars: {
      '--hl-radius-1': `${radiusLayer1}px`,
      '--hl-radius-2': `${radiusLayer2}px`,
      '--hl-radius': `${radius}px`,
      '--hl-radius-well': `${wellRadius}px`,
      '--hl-gap': `${gap}px`,
      '--hl-pad': `${pad}px`,
      '--hl-pane-pad': `${panePadding}px`,
      '--hl-tab-h': `${tabHeight}px`
    }
  }
}

export function readSheet(path) {
  const curves = {}
  for (const name of Object.keys(CURVE_DEFAULTS)) {
    const p = `curves.${name}`
    curves[name] = {
      expression: effectiveExpression(p),
      default: CURVE_DEFAULTS[name],
      layer: layerFor(p),
      sample: SAMPLE_TS.map((t) => sampleNamedCurve(name, t))
    }
  }
  const tree = {}
  for (const [p, spec] of Object.entries(TREE_PATHS)) {
    if (!tree[spec.leaf]) tree[spec.leaf] = {}
    tree[spec.leaf][spec.field] = {
      expression: effectiveExpression(p),
      default: TREE_DEFAULTS[spec.leaf][spec.field],
      layer: layerFor(p)
    }
  }
  const geometry = {}
  for (const [p, spec] of Object.entries(GEOMETRY_PATHS)) {
    geometry[spec.key] = {
      expression: effectiveExpression(p),
      default: GEOMETRY_DEFAULTS[spec.key],
      value: resolvedGeometry[spec.key],
      layer: layerFor(p)
    }
  }
  const storage = runtimeStorage()
  const doc = {
    version: SHEET_VERSION,
    dialect: SHEET_DIALECT,
    revision,
    persistence: storage ? 'localStorage' : 'session',
    storageKey: storage ? STORAGE_KEY : null,
    aliases: { ...CURVE_ALIASES },
    curves,
    tree,
    geometry,
    overrides: { ...overrides }
  }
  if (!path) return { ok: true, sheet: doc }
  if (!knownPath(path)) {
    return errorResult([pathError(path, null, `unknown path ${path}`)])
  }
  const canonical = canonicalPath(path)
  return {
    ok: true,
    revision,
    path: canonical,
    expression: effectiveExpression(canonical),
    layer: layerFor(canonical),
    sheet: doc
  }
}

export function validateFormula(path, expression) {
  if (!knownPath(path)) {
    return errorResult([pathError(path, expression, `unknown path ${path}`)])
  }
  const canonical = canonicalPath(path)
  const expr = String(expression ?? '')
  try {
    if (canonical.startsWith('curves.')) {
      const compiled = compileExpressionSafe(canonical, expr)
      validateCurve(compiled)
    } else if (GEOMETRY_PATHS[canonical]) {
      const nextOverrides = { ...overrides, [canonical]: expr }
      compileGeometryTable(nextOverrides)
    } else {
      const spec = TREE_PATHS[canonical]
      const compiled = compileExpressionSafe(canonical, expr)
      validateTree(compiled, spec.min)
    }
  } catch (err) {
    return errorResult([
      pathError(canonical, expression, err instanceof Error ? err.message : String(err))
    ])
  }
  return { ok: true, path: canonical, expression: expr, dryRun: true }
}

export function setFormula(path, expression) {
  if (!knownPath(path)) {
    return errorResult([pathError(path, expression, `unknown path ${path}`)])
  }
  const canonical = canonicalPath(path)
  const previous = effectiveExpression(canonical)
  const nextOverrides = { ...overrides, [canonical]: String(expression ?? '') }
  try {
    applyCompiled(nextOverrides)
  } catch (err) {
    restoreState(lastGood)
    return errorResult([
      pathError(canonical, expression, err instanceof Error ? err.message : String(err))
    ])
  }
  revision += 1
  lastGood = snapshotState()
  persistOverrides()
  notify()
  return {
    ok: true,
    revision,
    path: canonical,
    previous,
    next: effectiveExpression(canonical)
  }
}

export function resetFormulas(path) {
  if (path) {
    if (!knownPath(path)) {
      return errorResult([pathError(path, null, `unknown path ${path}`)])
    }
    const canonical = canonicalPath(path)
    const nextOverrides = { ...overrides }
    delete nextOverrides[canonical]
    try {
      applyCompiled(nextOverrides)
    } catch (err) {
      restoreState(lastGood)
      return errorResult([
        pathError(canonical, null, err instanceof Error ? err.message : String(err))
      ])
    }
  } else {
    bootCompile()
  }
  revision += 1
  lastGood = snapshotState()
  persistOverrides()
  notify()
  return { ok: true, revision, path: path ? canonicalPath(path) : null }
}

export function reloadFormulaSheetFromStorage() {
  bootCompile()
  hydrateFromStorage()
  notify()
  return readSheet()
}

export function resetFormulaSheetForTests() {
  try {
    runtimeStorage()?.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
  bootCompile()
  revision = 0
  lastGood = snapshotState()
}
