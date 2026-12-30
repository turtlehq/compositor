import type { EvalContextV1 } from '../formula-core/context.ts'
import { createExpressionCompiler } from './evaluate.ts'
import type { ExpressionCompiler } from './evaluate.ts'
import { MOTION_REGISTRY_V1 } from './registry.ts'
import type { CompiledExpression, MotionBuiltinRegistry } from './types.ts'

export interface CompiledChannels {
	readonly names: readonly string[]
	readonly compiled: Readonly<Record<string, CompiledExpression>>
	readonly deps: Readonly<Record<string, readonly string[]>>
	sample(ctx: EvalContextV1): Record<string, unknown>
	sampleNumbers(ctx: EvalContextV1): Record<string, number>
}

/** Compile a named group of channel formulas using an existing expression compiler. */
export function compileChannelGroup(
	compiler: ExpressionCompiler,
	expressions: Record<string, string>
): CompiledChannels {
	const compiled: Record<string, CompiledExpression> = {}
	const deps: Record<string, readonly string[]> = {}
	for (const [name, source] of Object.entries(expressions)) {
		const expr = compiler.compile(source)
		compiled[name] = expr
		deps[name] = expr.deps
	}
	const names = Object.keys(compiled)
	return {
		names,
		compiled,
		deps,
		sample(ctx) {
			const out: Record<string, unknown> = {}
			for (const name of names) out[name] = compiled[name].evaluate(ctx)
			return out
		},
		sampleNumbers(ctx) {
			const out: Record<string, number> = {}
			for (const name of names) out[name] = compiled[name].evaluateNumber(ctx)
			return out
		},
	}
}

/** Compile named animation channels (e.g. `{ x: "$lerp(...)", w: ... }`) once. */
export function compileChannels(
	expressions: Record<string, string>,
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V1
): CompiledChannels {
	return compileChannelGroup(createExpressionCompiler(registry), expressions)
}
