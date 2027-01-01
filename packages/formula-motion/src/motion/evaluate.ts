import { parse } from '../formula-core/index.ts'
import { callBuiltin } from '../formula-core/registry.ts'
import { resolveField } from '../formula-core/context.ts'
import type { EvalContextV1 } from '../formula-core/context.ts'
import type { ExprNode } from '../formula-core/ir.ts'
import { compileAst } from './compile.ts'
import { MOTION_REGISTRY_V1, assertAdditiveRegistry } from './registry.ts'
import type { CompiledExpression, MotionBuiltinRegistry } from './types.ts'

const validated = new WeakSet<MotionBuiltinRegistry>()

function ensureRegistry(registry: MotionBuiltinRegistry): void {
	if (validated.has(registry)) return
	assertAdditiveRegistry(registry)
	validated.add(registry)
}

/**
 * Interpreter over formula-core ASTs with host builtins layered over the frozen
 * v1 builtins. Mirrors formula-core's `evaluateNode` switch; standard calls delegate
 * to its `callBuiltin` with our evaluator as `evalChild`.
 *
 * Used as the semantic reference and by one-shot `evaluateMotionExpression`.
 * Repeated/frame evaluation goes through the closure compiler in `compile.ts`.
 */
export function evaluateAst(
	node: ExprNode,
	ctx: EvalContextV1,
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V1
): unknown {
	ensureRegistry(registry)
	switch (node.kind) {
		case 'number':
			return node.value
		case 'null':
			return null
		case 'string':
			return node.value
		case 'bool':
			return node.value
		case 'field':
			return resolveField(ctx, node.path, node.scope)
		case 'unary':
			return -Number(evaluateAst(node.arg, ctx, registry))
		case 'binop': {
			const l = Number(evaluateAst(node.left, ctx, registry))
			const r = Number(evaluateAst(node.right, ctx, registry))
			switch (node.op) {
				case '+':
					return l + r
				case '-':
					return l - r
				case '*':
					return l * r
				case '/':
					return l / r
			}
		}
		case 'call': {
			const host = registry.builtins[node.name]
			if (host) {
				if (node.args.length < host.minArgs || node.args.length > host.maxArgs) {
					throw new Error(
						`${node.name} expects ${host.minArgs}..${host.maxArgs} args, got ${node.args.length}`
					)
				}
				const args = node.args.map((arg) => evaluateAst(arg, ctx, registry))
				return host.call(args, ctx)
			}
			return callBuiltin(node.name, node.args, ctx, (child) =>
				evaluateAst(child, ctx, registry)
			)
		}
		default: {
			const _exhaustive: never = node
			return _exhaustive
		}
	}
}

export interface ExpressionCompiler {
	compile(source: string): CompiledExpression
	readonly size: number
}

/** Parse-once expression cache: per-frame evaluation walks closure-compiled ASTs only. */
export function createExpressionCompiler(
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V1
): ExpressionCompiler {
	ensureRegistry(registry)
	const cache = new Map<string, CompiledExpression>()

	return {
		get size() {
			return cache.size
		},
		compile(source: string): CompiledExpression {
			const hit = cache.get(source)
			if (hit) return hit
			const ast = parse(source, 'kernel-fn')
			const closure = compileAst(ast, registry)
			const compiled: CompiledExpression = {
				source,
				ast,
				deps: closure.deps,
				evaluate: closure.evaluate,
				evaluateNumber(ctx: EvalContextV1): number {
					return Number(closure.evaluate(ctx))
				},
			}
			cache.set(source, compiled)
			return compiled
		},
	}
}

/** Compile one expression outside a shared cache (convenience for one-off use). */
export function compileExpression(
	source: string,
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V1
): CompiledExpression {
	return createExpressionCompiler(registry).compile(source)
}

/** One-shot parse + evaluate. Prefer a compiler when evaluating each frame. */
export function evaluateMotionExpression(
	source: string,
	ctx: EvalContextV1,
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V1
): unknown {
	return evaluateAst(parse(source, 'kernel-fn'), ctx, registry)
}
