#!/usr/bin/env bun
// Micro-benchmark: formula-core interpreter vs closure-compiled expressions,
// plus per-frame throughput for the Horizon formula sheet.
import {
	compileExpression,
	createExpressionCompiler,
	evaluateMotionExpression,
} from '../src/motion/index.ts'
import { createHorizonMotionSheet } from '../src/horizon/index.ts'

const expr = '$lerp($from, $to, $bezier($t, 0.16, 1, 0.3, 1))'
const compiled = compileExpression(expr)
const record = { from: 0, to: 500, t: 0.37 }
const N = 200_000

for (let i = 0; i < 2_000; i++) {
	compiled.evaluateNumber({ record })
	evaluateMotionExpression(expr, { record })
}

let t0 = performance.now()
for (let i = 0; i < N; i++) {
	record.t = (i % 1000) / 1000
	evaluateMotionExpression(expr, { record })
}
const interpretMs = performance.now() - t0

t0 = performance.now()
for (let i = 0; i < N; i++) {
	record.t = (i % 1000) / 1000
	compiled.evaluateNumber({ record })
}
const compiledMs = performance.now() - t0

console.log(
	`single expression (${N.toLocaleString()} evals): interpreter=${interpretMs.toFixed(1)}ms ` +
		`closure=${compiledMs.toFixed(1)}ms speedup=${(interpretMs / compiledMs).toFixed(2)}x`
)

const compiler = createExpressionCompiler()
for (const source of ['$lerp(0, 1, $t)', '$lerp(0, 1, $t)', '$lerp(0, 1, $t)']) compiler.compile(source)
console.log(`parse-once cache: 3 compiles of 1 source -> cache size ${compiler.size}`)

const sheet = createHorizonMotionSheet()
const ctx = {
	record: {
		fromX: 100,
		fromY: 20,
		fromW: 300,
		fromH: 400,
		toX: 0,
		toY: 20,
		toW: 500,
		toH: 300,
		eased: 0.37,
	},
}
for (let i = 0; i < 2_000; i++) sheet.reflow.sampleNumbers(ctx)
const M = 50_000
t0 = performance.now()
for (let i = 0; i < M; i++) {
	ctx.record.eased = (i % 1000) / 1000
	sheet.reflow.sampleNumbers(ctx)
}
const sheetMs = performance.now() - t0
console.log(
	`Horizon sheet (${sheet.formulaCount} formulas compiled): 5 reflow channels = ` +
		`${((sheetMs * 1000) / M).toFixed(2)} us/frame`
)
