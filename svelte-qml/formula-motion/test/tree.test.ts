import { describe, expect, test } from 'bun:test'
import { createMotionTree, formula } from '../src/motion/index.ts'
import type { MotionTreeDefinition } from '../src/motion/index.ts'

function horizonLikeTree(): MotionTreeDefinition {
	return {
		global: {
			enabled: true,
			durationMs: 280,
			curve: 'outExpo',
			style: 'slide',
			minRatio: 1,
			pointerOnly: false,
		},
		panes: {
			parent: 'global',
			curve: 'springLayout',
			pointerOnly: true,
		},
		panesMove: {
			parent: 'panes',
			reduced: 'disable',
		},
		panesOut: {
			parent: 'panes',
			durationMs: 150,
			curve: 'outExpo',
			style: 'popin',
			minRatio: 0.96,
			reduced: 'disable',
		},
		tabs: {
			parent: 'global',
			durationMs: 170,
			curve: 'tab',
		},
		tabsIn: {
			parent: 'tabs',
			style: 'popin',
			minRatio: 0.88,
			reduced: 'disable',
		},
		tabsMove: {
			parent: 'tabs',
			curve: 'tab',
			style: 'slide',
			minRatio: 1,
			reduced: 'disable',
		},
		tabsOut: {
			parent: 'tabs',
			durationMs: 136,
			style: 'popin',
			minRatio: 0.86,
			reduced: 'disable',
		},
		fadeSwitch: {
			parent: 'global',
			durationMs: 150,
			style: 'fade',
		},
	}
}

describe('inheriting formula-valued animation tree', () => {
	test('leaf inherits global defaults and overrides along the parent chain', () => {
		const tree = createMotionTree(horizonLikeTree())
		const move = tree.resolve('panesMove', { motion: 'full', cause: 'pointer' })
		expect(move).toEqual({
			leaf: 'panesMove',
			enabled: true,
			durationMs: 280,
			curve: 'springLayout',
			style: 'slide',
			minRatio: 1,
			pointerOnly: true,
			reduced: 'disable',
		})

		const out = tree.resolve('panesOut', { motion: 'full', cause: 'pointer' })
		expect(out.durationMs).toBe(150)
		expect(out.style).toBe('popin')
		expect(out.minRatio).toBe(0.96)
	})

	test('keyboard cause skips pointerOnly leaves only', () => {
		const tree = createMotionTree(horizonLikeTree())
		const move = tree.resolve('panesMove', { motion: 'full', cause: 'keyboard' })
		expect(move.enabled).toBe(false)
		expect(move.durationMs).toBe(0)
		expect(move.style).toBe('none')

		const fade = tree.resolve('fadeSwitch', { motion: 'full', cause: 'keyboard' })
		expect(fade.enabled).toBe(true)
		expect(fade.durationMs).toBe(150)
	})

	test('reduced disables spatial leaves and shortens the rest to 80ms fade', () => {
		const tree = createMotionTree(horizonLikeTree())
		const move = tree.resolve('panesMove', { motion: 'reduced', cause: 'pointer' })
		expect(move.enabled).toBe(false)
		expect(move.style).toBe('none')

		const fade = tree.resolve('fadeSwitch', { motion: 'reduced', cause: 'pointer' })
		expect(fade.enabled).toBe(true)
		expect(fade.durationMs).toBe(80)
		expect(fade.curve).toBe('outExpo')
		expect(fade.style).toBe('fade')
		expect(fade.minRatio).toBe(1)
	})

	test('none disables everything', () => {
		const tree = createMotionTree(horizonLikeTree())
		for (const leaf of tree.leafIds) {
			const spec = tree.resolve(leaf, { motion: 'none', cause: 'pointer' })
			expect(spec.enabled).toBe(false)
			expect(spec.durationMs).toBe(0)
			expect(spec.style).toBe('none')
		}
	})

	test('formula leaf computes from inherited field and external vars', () => {
		const tree = createMotionTree({
			global: { durationMs: 280 },
			reducedAware: {
				parent: 'global',
				durationMs: formula(
					'$mul($durationMs, $if($eq($motion, "reduced"), 0.25, 1))'
				),
			},
			scaled: {
				parent: 'global',
				durationMs: formula('$mul($baseMs, $scale)'),
			},
		})
		expect(tree.compiledFormulaCount).toBe(2)

		const full = tree.resolve('reducedAware', { motion: 'full' })
		expect(full.durationMs).toBe(280)
		const reduced = tree.resolve('reducedAware', { motion: 'reduced' })
		expect(reduced.durationMs).toBe(70)
		expect(reduced.style).toBe('fade')

		const scaled = tree.resolve('scaled', {
			motion: 'full',
			vars: { baseMs: 200, scale: 0.5 },
		})
		expect(scaled.durationMs).toBe(100)
	})

	test('formula evaluation order sees ancestor value, not sibling override', () => {
		const tree = createMotionTree({
			global: { durationMs: 280 },
			half: { parent: 'global', durationMs: formula('$mul($durationMs, 0.5)') },
			child: { parent: 'half' },
			sameLeafRef: {
				parent: 'global',
				durationMs: formula('$mul($durationMs, 0.5)'),
				minRatio: formula('$div($durationMs, 560)'),
			},
		})
		expect(tree.resolve('half', { motion: 'full' }).durationMs).toBe(140)
		expect(tree.resolve('child', { motion: 'full' }).durationMs).toBe(140)
		// minRatio in the same leaf sees the inherited 280, not the leaf's new 140.
		const same = tree.resolve('sameLeafRef', { motion: 'full' })
		expect(same.durationMs).toBe(140)
		expect(same.minRatio).toBe(0.5)
	})

	test('overrides apply per chain id before reduced/none gating and are visible to child formulas', () => {
		const tree = createMotionTree({
			global: { durationMs: 280 },
			parent: { parent: 'global', durationMs: 170, curve: 'tab' },
			child: {
				parent: 'parent',
				durationMs: formula('$round($mul($durationMs, 0.8))'),
				style: 'popin',
			},
			other: { parent: 'global', durationMs: 200 },
		})
		const overridden = tree.resolve('child', {
			motion: 'full',
			overrides: { parent: { durationMs: 400, curve: 'snappy' } },
		})
		expect(overridden.durationMs).toBe(320)
		expect(overridden.curve).toBe('snappy')
		expect(overridden.style).toBe('popin')

		const selfOverride = tree.resolve('child', {
			motion: 'full',
			overrides: { child: { enabled: false } },
		})
		expect(selfOverride.enabled).toBe(false)
		expect(selfOverride.durationMs).toBe(0)
		expect(selfOverride.style).toBe('none')

		const touchedSibling = tree.resolve('other', {
			motion: 'full',
			overrides: { parent: { durationMs: 400 } },
		})
		expect(touchedSibling.durationMs).toBe(200)

		const reduced = tree.resolve('child', {
			motion: 'reduced',
			overrides: { parent: { durationMs: 900 } },
		})
		expect(reduced.durationMs).toBe(80)
		expect(reduced.style).toBe('fade')
	})

	test('formula gates enabled and validates resolved values', () => {
		const tree = createMotionTree({
			global: { durationMs: 280 },
			pointerFormula: {
				parent: 'global',
				pointerOnly: formula('$eq($cause, "keyboard")'),
				enabled: formula('$gt($durationMs, 0)'),
			},
			badDuration: {
				parent: 'global',
				durationMs: formula('$mul($durationMs, -1)'),
			},
		})
		expect(tree.resolve('pointerFormula', { motion: 'full', cause: 'pointer' }).enabled).toBe(
			true
		)
		expect(
			tree.resolve('pointerFormula', { motion: 'full', cause: 'keyboard' }).enabled
		).toBe(false)
		expect(() => tree.resolve('badDuration', { motion: 'full' })).toThrow(/durationMs must be >= 0/)
	})
})

describe('tree validation', () => {
	test('rejects missing global, missing parent, cycles, unknown fields, bad formulas', () => {
		expect(() =>
			createMotionTree({} as unknown as MotionTreeDefinition)
		).toThrow(/requires a global leaf/)

		expect(() =>
			createMotionTree({ global: {}, orphan: { parent: 'nope' } })
		).toThrow(/missing parent nope/)

		expect(() =>
			createMotionTree({
				global: {},
				a: { parent: 'b' },
				b: { parent: 'a' },
			})
		).toThrow(/parent cycle/)

		expect(() =>
			createMotionTree({
				global: { duratonMs: 280 } as unknown as MotionTreeDefinition['global'],
			})
		).toThrow(/unknown field duratonMs/)

		expect(() =>
			createMotionTree({
				global: { durationMs: formula('mul(1,') },
			})
		).toThrow(/ParseError|cannot parse|unexpected/i)
	})

	test('rejects unknown leaf at resolve', () => {
		const tree = createMotionTree({ global: {} })
		expect(() => tree.resolve('missing', { motion: 'full' })).toThrow(/Unknown motion leaf/)
	})
})
