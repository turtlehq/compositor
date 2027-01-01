import { resolveField } from '../formula-core/context.ts'
import type { EvalContextV1 } from '../formula-core/context.ts'
import type { ExprNode } from '../formula-core/ir.ts'
import { callBuiltin, V1_BUILTIN_NAMES } from '../formula-core/registry.ts'
import { assertAdditiveRegistry } from './registry.ts'
import type { MotionBuiltinRegistry } from './types.ts'

type EvalFn = (ctx: EvalContextV1) => unknown

interface CompiledNode {
	fn: EvalFn
	isConst: boolean
	constValue?: unknown
}

const FROZEN_BUILTINS = new Set<string>(V1_BUILTIN_NAMES)

function arityLabel(minArgs: number, maxArgs: number): string {
	return maxArgs === Infinity ? `at least ${minArgs}` : `${minArgs}..${maxArgs}`
}

/** Validate host/frozen call names and custom arity before walking at runtime. */
export function validateCalls(node: ExprNode, registry: MotionBuiltinRegistry): void {
	switch (node.kind) {
		case 'binop':
			validateCalls(node.left, registry)
			validateCalls(node.right, registry)
			return
		case 'unary':
			validateCalls(node.arg, registry)
			return
		case 'call': {
			const host = registry.builtins[node.name]
			if (!host && !FROZEN_BUILTINS.has(node.name)) {
				throw new Error(`Unknown function: ${node.name}`)
			}
			if (host && (node.args.length < host.minArgs || node.args.length > host.maxArgs)) {
				throw new Error(
					`${node.name} expects ${arityLabel(host.minArgs, host.maxArgs)} args, got ${node.args.length}`
				)
			}
			for (const arg of node.args) validateCalls(arg, registry)
			return
		}
		default:
			return
	}
}

function constant(value: unknown): CompiledNode {
	return { fn: () => value, isConst: true, constValue: value }
}

function fieldDep(node: Extract<ExprNode, { kind: 'field' }>): string {
	const path = node.path.join('.')
	return node.scope === 'request' ? `@request.${path}` : path
}

function compileNode(
	node: ExprNode,
	registry: MotionBuiltinRegistry,
	deps: Set<string>
): CompiledNode {
	switch (node.kind) {
		case 'number':
		case 'null':
		case 'string':
		case 'bool':
			return constant(node.kind === 'null' ? null : node.value)

		case 'field': {
			deps.add(fieldDep(node))
			const { path, scope } = node
			return { fn: (ctx) => resolveField(ctx, path, scope), isConst: false }
		}

		case 'unary': {
			const arg = compileNode(node.arg, registry, deps)
			if (arg.isConst) return constant(-Number(arg.constValue))
			return { fn: (ctx) => -Number(arg.fn(ctx)), isConst: false }
		}

		case 'binop': {
			const left = compileNode(node.left, registry, deps)
			const right = compileNode(node.right, registry, deps)
			if (left.isConst && right.isConst) {
				const l = Number(left.constValue)
				const r = Number(right.constValue)
				switch (node.op) {
					case '+':
						return constant(l + r)
					case '-':
						return constant(l - r)
					case '*':
						return constant(l * r)
					case '/':
						return constant(l / r)
				}
			}
			switch (node.op) {
				case '+':
					return {
						fn: (ctx) => Number(left.fn(ctx)) + Number(right.fn(ctx)),
						isConst: false,
					}
				case '-':
					return {
						fn: (ctx) => Number(left.fn(ctx)) - Number(right.fn(ctx)),
						isConst: false,
					}
				case '*':
					return {
						fn: (ctx) => Number(left.fn(ctx)) * Number(right.fn(ctx)),
						isConst: false,
					}
				case '/':
					return {
						fn: (ctx) => Number(left.fn(ctx)) / Number(right.fn(ctx)),
						isConst: false,
					}
			}
		}

		case 'call': {
			const host = registry.builtins[node.name]
			const args = node.args.map((arg) => compileNode(arg, registry, deps))
			if (host) {
				return {
					fn: (ctx) => host.call(args.map((arg) => arg.fn(ctx)), ctx),
					isConst: false,
				}
			}
			// Frozen v1 builtin: keep formula-core's implementation as the single
			// semantics authority; only the argument evaluation is closure-compiled.
			const byNode = new Map<ExprNode, EvalFn>()
			node.args.forEach((argNode, i) => byNode.set(argNode, args[i].fn))
			if (args.every((arg) => arg.isConst)) {
				const constants = new Map<ExprNode, unknown>()
				node.args.forEach((argNode, i) => constants.set(argNode, args[i].constValue))
				const value = callBuiltin(node.name, node.args, { record: {} }, (child) =>
					constants.get(child)
				)
				return constant(value)
			}
			return {
				fn: (ctx) =>
					callBuiltin(node.name, node.args, ctx, (child) => byNode.get(child)!(ctx)),
				isConst: false,
			}
		}

		default: {
			const _exhaustive: never = node
			return _exhaustive
		}
	}
}

export interface CompiledClosure {
	evaluate: EvalFn
	/** Sorted field paths read by the expression (`@request.*` for request scope). */
	deps: readonly string[]
}

const checked = new WeakSet<MotionBuiltinRegistry>()

/**
 * Compile a validated formula-core AST into a tree of closures.
 * No eval / new Function: each AST node becomes a JS closure once.
 * Literal-only arithmetic/unary subtrees are folded at compile time.
 */
export function compileAst(
	node: ExprNode,
	registry: MotionBuiltinRegistry
): CompiledClosure {
	if (!checked.has(registry)) {
		assertAdditiveRegistry(registry)
		checked.add(registry)
	}
	validateCalls(node, registry)
	const deps = new Set<string>()
	const compiled = compileNode(node, registry, deps)
	const depsList = [...deps].sort()
	if (compiled.isConst) {
		const value = compiled.constValue
		return { evaluate: () => value, deps: depsList }
	}
	return { evaluate: compiled.fn, deps: depsList }
}
