import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveNumericVarToken, applyClasses } from '../src/tw.js'
import { setThemeTokens } from '../src/css-vars.js'

function mockElement(cls) {
  return {
    name: 'box',
    item: { __alive: true, radius: 0 },
    attributes: { class: cls },
    parent: null,
    cssVars: null
  }
}

test('resolveNumericVarToken resolves numeric var(--token[, fallback]) arbitrary utilities', () => {
  setThemeTokens({
    '--hl-radius-2': '10px',
    '--hl-radius-well': '4px',
    '--hl-gap': '6px',
    '--hl-pad': '6px',
    '--bits-select-anchor-width': '240'
  })
  const el = mockElement('')
  const used = new Set()

  assert.equal(resolveNumericVarToken('rounded-[var(--hl-radius-2)]', el, used), 'rounded-[10px]')
  assert.equal(resolveNumericVarToken('rounded-[var(--hl-radius-well)]', el, used), 'rounded-[4px]')
  assert.equal(resolveNumericVarToken('gap-[var(--hl-gap)]', el, used), 'gap-[6px]')
  assert.equal(resolveNumericVarToken('p-[var(--hl-pad)]', el, used), 'p-[6px]')
  assert.equal(resolveNumericVarToken('min-w-[var(--bits-select-anchor-width)]', el, used), 'min-w-[240px]')
  assert.equal(resolveNumericVarToken('rounded-[var(--missing, 8px)]', el, used), 'rounded-[8px]')
  assert.equal(resolveNumericVarToken('rounded-[10px]', el, used), 'rounded-[10px]')
  assert.equal(resolveNumericVarToken('rounded-[var(--missing)]', el, used), null)
  // Color utilities like border-[var(--hl-border-subtle)] must NOT be treated as numeric px widths.
  assert.equal(resolveNumericVarToken('border-[var(--hl-border-subtle)]', el, used), 'border-[var(--hl-border-subtle)]')

  assert.ok(used.has('--hl-radius-2'))
  assert.ok(used.has('--hl-gap'))
  assert.ok(used.has('--bits-select-anchor-width'))

  // Zero is allowed for Horizon geometry vars, but not for --bits-* anchor widths.
  setThemeTokens({ '--hl-radius-2': '0px', '--bits-select-anchor-width': '0' })
  assert.equal(resolveNumericVarToken('rounded-[var(--hl-radius-2)]', el, used), 'rounded-[0px]')
  assert.equal(resolveNumericVarToken('min-w-[var(--bits-select-anchor-width)]', el, used), null)
})

test('applyClasses subscribes to numeric var(--hl-radius-2) and re-applies live on token change', async () => {
  setThemeTokens({ '--hl-radius-2': '10px', '--hl-gap': '6px' })
  const el = mockElement('rounded-[var(--hl-radius-2)] gap-[var(--hl-gap)]')
  const assigned = []
  const assign = (_item, prop, value) => {
    assigned.push([prop, value])
  }

  applyClasses(el, assign)
  const lastRadius = () => {
    for (let i = assigned.length - 1; i >= 0; i--) {
      if (assigned[i][0] === 'radius') return assigned[i][1]
    }
    return undefined
  }
  assert.equal(lastRadius(), 10)

  // Live update without rebuild or reload.
  setThemeTokens({ '--hl-radius-2': '18px' })
  await new Promise((r) => queueMicrotask(r))
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(lastRadius(), 18)

  // Reset to 0px updates cleanly.
  setThemeTokens({ '--hl-radius-2': '0px' })
  await new Promise((r) => queueMicrotask(r))
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(lastRadius(), 0)
})
