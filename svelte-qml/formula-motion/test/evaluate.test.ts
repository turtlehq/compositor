import { describe, expect, test } from 'bun:test'
import { parseAndEvaluate, ParseError, V1_BUILTIN_NAMES } from '../src/formula-core/index.ts'
import type { EvalContextV1 } from '../src/formula-core/index.ts'
import {
	assertAdditiveRegistry,
	compileExpression,
	createExpressionCompiler,
	evaluateMotionExpression,
	MOTION_REGISTRY_V1,
	springStepResponse,
} from '../src/motion/index.ts'
import type { MotionBuiltinRegistry } from '../src/motion/index.ts'

const ctx: EvalContextV1 = {
	record: {
		durationMs: 280,
		motion: 'reduced',
		a: 2,
		b: 3.5,
	},
}

describe('parity with frozen formula-core v1', () => {
	const expressions = [
		'$add(1, 2, $a)',
		'$sub(10, 4)',
		'$mul($a, $b)',
		'$div(7, 2)',
		'$if($gt($a, 1), "yes", "no")',
		'$eq($motion, "reduced")',
		'$round(3.14159, 3)',
		'$concat("a", $a, null)',
		'$add($missing, 5)',
		'$mul($durationMs, $if($eq($motion, "reduced"), 0.25, 1))',
	]

	for (const expr of expressions) {
		test(expr, () => {
			const expected = parseAndEvaluate(expr, 'kernel-fn', ctx)
			const actual = evaluateMotionExpression(expr, ctx)
			expect(actual).toBe(expected)
		})
	}

	test('all 9 frozen builtin names are offered by formula-core', () => {
		expect([...V1_BUILTIN_NAMES].sort()).toEqual([
			'$add',
			'$concat',
			'$div',
			'$eq',
			'$gt',
			'$if',
			'$mul',
			'$round',
			'$sub',
		])
	})
})

describe('motion-v1 host builtins', () => {
	test('$lerp and nested standard calls compose', () => {
		expect(evaluateMotionExpression('$lerp(0, 10, 0.5)', ctx)).toBe(5)
		expect(evaluateMotionExpression('$add($lerp(0, 10, 0.5), 2)', ctx)).toBe(7)
		expect(evaluateMotionExpression('$lerp($round(1.49), 10, 0.5)', ctx)).toBe(5.5)
	})

	test('$clamp clamps to bounds', () => {
		expect(evaluateMotionExpression('$clamp(5, 0, 3)', ctx)).toBe(3)
		expect(evaluateMotionExpression('$clamp(-2, 0, 3)', ctx)).toBe(0)
		expect(evaluateMotionExpression('$clamp($mul(3, 3), 0, 5)', ctx)).toBe(5)
	})

	test('$bezier hits endpoints and matches out-expo shape', () => {
		expect(evaluateMotionExpression('$bezier(0, 0.16, 1, 0.3, 1)', ctx)).toBe(0)
		expect(evaluateMotionExpression('$bezier(1, 0.16, 1, 0.3, 1)', ctx)).toBe(1)
		const mid = Number(
			evaluateMotionExpression('$bezier(0.5, 0.16, 1, 0.3, 1)', ctx)
		)
		expect(mid).toBeGreaterThan(0.5)
		expect(mid).toBeLessThanOrEqual(1)
	})

	test('$spring starts at 0, settles near 1, can overshoot when underdamped', () => {
		expect(evaluateMotionExpression('$spring(0, 0.26, 1)', ctx)).toBe(0)
		expect(springStepResponse(1, 0.26, 1)).toBeCloseTo(1, 2)
		expect(springStepResponse(1, 0.26, 0.5)).toBeCloseTo(1, 1)
		let peak = 0
		for (let t = 0; t <= 1; t += 0.01) peak = Math.max(peak, springStepResponse(t, 0.32, 0.78))
		expect(peak).toBeGreaterThan(1)
	})
})

describe('registry boundary and errors', () => {
	test('rejects shadowing a frozen builtin name', () => {
		const bad: MotionBuiltinRegistry = {
			version: 'bad-v1',
			builtins: {
				$add: { minArgs: 1, maxArgs: 1, call: () => 0 },
			},
		}
		expect(() => assertAdditiveRegistry(bad)).toThrow(/shadows frozen/)
		expect(() => evaluateMotionExpression('$add(1, 2)', ctx, bad)).toThrow(/shadows frozen/)
	})

	test('unknown function, bad arity, and parse errors are loud', () => {
		expect(() => evaluateMotionExpression('$nope(1)', ctx)).toThrow(/Unknown function/)
		expect(() => evaluateMotionExpression('$lerp(1, 2)', ctx)).toThrow(/expects 3\.\.3 args/)
		expect(() => evaluateMotionExpression('mul(1,', ctx)).toThrow(ParseError)
	})

	test('named motion-v1 builtins are additive only', () => {
		expect(Object.keys(MOTION_REGISTRY_V1.builtins).sort()).toEqual([
			'$bezier',
			'$clamp',
			'$lerp',
			'$spring',
		])
		expect(() => assertAdditiveRegistry(MOTION_REGISTRY_V1)).not.toThrow()
	})
})

describe('parse-once compilation', () => {
	test('compiler caches parsed ASTs by source', () => {
		const compiler = createExpressionCompiler()
		const a = compiler.compile('$lerp($from, $to, $t)')
		const b = compiler.compile('$lerp($from, $to, $t)')
		expect(a).toBe(b)
		expect(compiler.size).toBe(1)
		expect(a.evaluateNumber({ record: { from: 10, to: 20, t: 0.25 } })).toBe(12.5)
	})

	test('compileExpression evaluates repeatedly without reparsing', () => {
		const compiled = compileExpression('$clamp($x, 0, 1)')
		expect(compiled.evaluateNumber({ record: { x: -0.5 } })).toBe(0)
		expect(compiled.evaluateNumber({ record: { x: 0.5 } })).toBe(0.5)
		expect(compiled.evaluateNumber({ record: { x: 2 } })).toBe(1)
	})
})
