import { describe, expect, test } from 'bun:test'
import { parseAndEvaluate } from '../src/formula-core/index.ts'
import {
	compileExpression,
	evaluateMotionExpression,
	MOTION_REGISTRY_V2,
	MOTION_REGISTRY_V1,
} from '../src/motion/index.ts'

const ctx = {
	record: {
		from: 10,
		to: 110,
		t: 0.5,
		fromX: 100,
		toX: 0,
		eased: 0.35,
		durationMs: 280,
		motion: 'reduced',
	},
}

describe('closure compiler', () => {
	const exprs = [
		'$add(1, 2, $durationMs)',
		'$sub($to, $from)',
		'$mul($durationMs, $if($eq($motion, "reduced"), 0.25, 1))',
		'$div(7, 2)',
		'$if($gt($from, 0), "yes", "no")',
		'$round($mul($durationMs, 0.333), 2)',
		'$concat("x=", $round($t, 3))',
		'$lerp($from, $to, $bezier($t, 0.16, 1, 0.3, 1))',
		'$clamp($add($from, 999), 0, $to)',
		'$add($missing, 5)',
	]

	for (const expr of exprs) {
		test(`closure matches interpreter and frozen core: ${expr}`, () => {
			const compiled = compileExpression(expr)
			const closureVal = compiled.evaluate(ctx)
			const interpreted = evaluateMotionExpression(expr, ctx)
			expect(closureVal).toBe(interpreted)
			if (!expr.includes('$lerp') && !expr.includes('$clamp')) {
				expect(closureVal).toBe(parseAndEvaluate(expr, 'kernel-fn', ctx))
			}
		})
	}

	test('extracts sorted field dependencies', () => {
		expect(compileExpression('$lerp($from, $to, $bezier($t, 0.16, 1, 0.3, 1))').deps).toEqual([
			'from',
			't',
			'to',
		])
		expect(
			compileExpression('$mul($durationMs, $if($eq($motion, "reduced"), 0.25, 1))').deps
		).toEqual(['durationMs', 'motion'])
	})

	test('folds constant subtrees at compile time', () => {
		const folded = compileExpression('$round($mul(2, 3.14159), 2)')
		expect(folded.deps).toEqual([])
		expect(folded.evaluateNumber({ record: {} })).toBe(6.28)

		const mixed = compileExpression('$add(1, 2, $durationMs)')
		expect(mixed.deps).toEqual(['durationMs'])
		expect(mixed.evaluateNumber({ record: { durationMs: 4 } })).toBe(7)
	})

	test('v2 registry compiles math builtins and keeps v1 builtins', () => {
		const compiled = compileExpression(
			'$min($max($abs($mod(-1, 3)), 1), $lerp(0, 10, 0.5))',
			MOTION_REGISTRY_V2
		)
		expect(compiled.evaluateNumber({ record: {} })).toBe(2)
		expect(compileExpression('$lerp(0, 10, 1)', MOTION_REGISTRY_V1).evaluateNumber({ record: {} })).toBe(10)
	})

	test('variadic $min/$max arity is enforced with a clear message', () => {
		expect(() => compileExpression('$min()', MOTION_REGISTRY_V2)).toThrow(/at least 1/)
		expect(
			compileExpression('$max(1)', MOTION_REGISTRY_V2).evaluateNumber({ record: {} })
		).toBe(1)
	})
})

describe('motion-v2 math builtins', () => {
	const cases: Array<[string, unknown]> = [
		['$min(3, 1, 2)', 1],
		['$max(3, 1, 2)', 3],
		['$abs(-4)', 4],
		['$floor(2.9)', 2],
		['$ceil(2.1)', 3],
		['$mod(-1, 3)', 2],
		['$mod(7, 3)', 1],
		['$sqrt(9)', 3],
		['$pow(2, 5)', 32],
		['$exp(0)', 1],
		['$sin(0)', 0],
		['$cos(0)', 1],
		['$lt(1, 2)', true],
		['$lte(2, 2)', true],
		['$gte(2, 3)', false],
		['$ne("a", "b")', true],
		['$ne(1, 1)', false],
	]

	for (const [expr, expected] of cases) {
		test(expr, () => {
			expect(compileExpression(expr, MOTION_REGISTRY_V2).evaluate({ record: {} })).toBe(expected)
		})
	}

	test('v2 is additive over frozen builtins and v1', () => {
		expect(MOTION_REGISTRY_V2.version).toBe('motion-v2')
		expect(Object.keys(MOTION_REGISTRY_V2.builtins)).toEqual(
			expect.arrayContaining([
				'$lerp',
				'$clamp',
				'$bezier',
				'$spring',
				'$min',
				'$max',
				'$exp',
				'$gte',
			])
		)
	})
})
