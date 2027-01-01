import test from 'node:test'
import assert from 'node:assert/strict'
import { computeLayoutRects } from '@turtle.tech/compositor'
import {
  GEOMETRY_DEFAULTS,
  readSheet,
  resetFormulaSheetForTests,
  resetFormulas,
  resolveGeometryTokens,
  setFormula,
  validateFormula
} from '../../../apps/compositor/src/motion/formula-sheet.js'
import { HORIZON_METRICS } from '../../../apps/compositor/src/theme/tokens.js'

test('default geometry formula sheet matches HORIZON_METRICS (10px card, 4px well, 6px gap)', () => {
  resetFormulaSheetForTests()
  const g = resolveGeometryTokens()

  assert.equal(g.radiusLayer1, HORIZON_METRICS.radiusLayer1)
  assert.equal(g.radiusLayer2, HORIZON_METRICS.radiusLayer2)
  assert.equal(g.radius, HORIZON_METRICS.radius)
  assert.equal(g.wellRadius, 4)
  assert.equal(g.gap, HORIZON_METRICS.gap)
  assert.equal(g.pad, HORIZON_METRICS.pad)
  assert.equal(g.panePadding, HORIZON_METRICS.panePadding)
  assert.equal(g.headerGap, HORIZON_METRICS.headerGap)
  assert.equal(g.tabHeight, HORIZON_METRICS.tabHeight)
  assert.equal(g.tabBarHeight, HORIZON_METRICS.tabBarHeight)
  assert.equal(g.toolbarHeight, HORIZON_METRICS.toolbarHeight)
  assert.equal(g.borderWidth, HORIZON_METRICS.borderWidth)

  assert.deepEqual(g.cssVars, {
    '--hl-radius-1': '16px',
    '--hl-radius-2': '10px',
    '--hl-radius': '4px',
    '--hl-radius-well': '4px',
    '--hl-gap': '6px',
    '--hl-pad': '6px',
    '--hl-pane-pad': '6px',
    '--hl-tab-h': '24px'
  })

  const sheet = readSheet()
  assert.equal(sheet.ok, true)
  assert.equal(sheet.sheet.geometry.radiusLayer2.default, GEOMETRY_DEFAULTS.radiusLayer2)
  assert.equal(sheet.sheet.geometry.wellRadius.value, 4)
})

test('geometry formula overrides recompute derived wellRadius, headerGap, and solver rects live', () => {
  resetFormulaSheetForTests()
  try {
    const r1 = setFormula('geometry.radiusLayer2', '18')
    assert.equal(r1.ok, true)
    const afterCard = resolveGeometryTokens()
    assert.equal(afterCard.radiusLayer2, 18)
    assert.equal(afterCard.wellRadius, 12)
    assert.equal(afterCard.cssVars['--hl-radius-2'], '18px')
    assert.equal(afterCard.cssVars['--hl-radius-well'], '12px')

    const splitRoot = {
      direction: 'horizontal',
      splitPoints: [0.5],
      views: [
        { id: 'p-1', tabs: ['v-1'], activeTabIndex: 0 },
        { id: 'p-2', tabs: ['v-2'], activeTabIndex: 0 }
      ]
    }
    const beforeRects = computeLayoutRects(splitRoot, { width: 1000, height: 600 }, resolveGeometryTokens())
    const r2 = setFormula('geometry.gap', '12')
    assert.equal(r2.ok, true)
    const afterGap = resolveGeometryTokens()
    assert.equal(afterGap.gap, 12)
    assert.equal(afterGap.headerGap, 12)
    const afterRects = computeLayoutRects(splitRoot, { width: 1000, height: 600 }, afterGap)
    assert.ok(afterRects.paneList[0].w < beforeRects.paneList[0].w)

    resetFormulas()
    assert.equal(resolveGeometryTokens().radiusLayer2, 10)
    assert.equal(resolveGeometryTokens().wellRadius, 4)
    assert.equal(resolveGeometryTokens().gap, 6)
  } finally {
    resetFormulaSheetForTests()
  }
})

test('geometry formula validation rejects out-of-range and invalid expressions atomically', () => {
  resetFormulaSheetForTests()
  try {
    assert.equal(validateFormula('geometry.radiusLayer2', '99').ok, false)
    assert.equal(validateFormula('geometry.radiusLayer2', '-2').ok, false)
    assert.equal(validateFormula('geometry.radiusLayer2', '$unknown()').ok, false)

    const bad = setFormula('geometry.radiusLayer2', '99')
    assert.equal(bad.ok, false)
    assert.equal(resolveGeometryTokens().radiusLayer2, 10)
    assert.equal(resolveGeometryTokens().wellRadius, 4)
  } finally {
    resetFormulaSheetForTests()
  }
})
