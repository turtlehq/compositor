import { describe, expect, test } from 'bun:test'
import { compileChannels, compileExpression } from '../src/motion/index.ts'

describe('frame channels', () => {
	test('compiles named channels once and samples a frame', () => {
		const channels = compileChannels({
			x: '$lerp($fromX, $toX, $bezier($t, 0.16, 1, 0.3, 1))',
			opacity: '$clamp($t, 0, 1)',
		})
		expect(channels.names).toEqual(['x', 'opacity'])
		const start = channels.sampleNumbers({
			record: { fromX: 0, toX: 300, t: 0 },
		})
		expect(start).toEqual({ x: 0, opacity: 0 })
		const end = channels.sampleNumbers({
			record: { fromX: 0, toX: 300, t: 1 },
		})
		expect(end).toEqual({ x: 300, opacity: 1 })
		const mid = channels.sampleNumbers({
			record: { fromX: 0, toX: 300, t: 0.5 },
		})
		expect(mid.x).toBeGreaterThan(150)
		expect(mid.x).toBeLessThanOrEqual(300)
	})

	test('sample preserves non-numeric results', () => {
		const channels = compileChannels({ label: '$concat("t=", $round($t, 2))' })
		expect(channels.sample({ record: { t: 0.256 } })).toEqual({ label: 't=0.26' })
	})

	test('bad channel expression fails at compile time', () => {
		expect(() => compileChannels({ bad: '$lerp(1, 2)' })).toThrow(/expects 3\.\.3 args/)
		expect(() => compileChannels({ unknown: '$nope(1)' })).toThrow(/Unknown function/)
		expect(() => compileChannels({ syntax: 'mul(1,' })).toThrow()
	})

	test('compiled expression is pure over context', () => {
		const expr = compileExpression('$lerp(0, 1, $spring($tSec, 0.26, 1))')
		const a = expr.evaluateNumber({ record: { tSec: 0.1 } })
		const b = expr.evaluateNumber({ record: { tSec: 0.1 } })
		expect(a).toBe(b)
		expect(a).toBeGreaterThan(0)
	})
})
