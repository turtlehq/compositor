import type { EvalContextV1 } from '../formula-core/context.ts'
import type { ExprNode } from '../formula-core/ir.ts'

/** Marker for a value that should be evaluated by formula-core instead of used literally. */
export interface Formula {
	readonly expr: string
}

export function formula(expr: string): Formula {
	return { expr }
}

export function isFormula(value: unknown): value is Formula {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as { expr?: unknown }).expr === 'string'
	)
}

export type FormulaField<T> = T | Formula

export interface MotionBuiltin {
	readonly minArgs: number
	readonly maxArgs: number
	readonly call: (args: unknown[], ctx: EvalContextV1) => unknown
}

export interface MotionBuiltinRegistry {
	readonly version: string
	readonly builtins: Readonly<Record<string, MotionBuiltin>>
}

export interface CompiledExpression {
	readonly source: string
	readonly ast: ExprNode
	/** Sorted field paths read by the expression (`@request.*` for request scope). */
	readonly deps: readonly string[]
	evaluate(ctx: EvalContextV1): unknown
	evaluateNumber(ctx: EvalContextV1): number
}

export type MotionTier = 'full' | 'reduced' | 'none'
export type MotionCause = 'pointer' | 'keyboard'
export type ReducedBehavior = 'disable' | 'shorten'

export interface MotionLeafDefinition {
	parent?: string
	enabled?: FormulaField<boolean>
	durationMs?: FormulaField<number>
	curve?: FormulaField<string>
	style?: FormulaField<string>
	minRatio?: FormulaField<number>
	pointerOnly?: FormulaField<boolean>
	reduced?: FormulaField<ReducedBehavior>
}

export type MotionTreeDefinition = {
	global: MotionLeafDefinition
} & Record<string, MotionLeafDefinition>

export interface ResolveOptions {
	motion: MotionTier
	cause?: MotionCause
	/** Extra fields visible to leaf formulas as `$name`. */
	vars?: Record<string, unknown>
	/**
	 * Per-chain-node field overrides, applied after that node's base fields and
	 * before reduced/none gating (same semantics as horizon's `overrides`).
	 */
	overrides?: Record<string, Partial<MotionLeafFields>>
}

export interface ResolvedMotionLeaf {
	leaf: string
	enabled: boolean
	durationMs: number
	curve: string
	style: string
	minRatio: number
	pointerOnly: boolean
	reduced: ReducedBehavior
}

export interface MotionLeafFields {
	enabled: boolean
	durationMs: number
	curve: string
	style: string
	minRatio: number
	pointerOnly: boolean
	reduced: ReducedBehavior
}

export interface MotionTree {
	readonly leafIds: readonly string[]
	/** Parse every formula in the tree once, up front. Throws on bad syntax. */
	readonly compiledFormulaCount: number
	resolve(leaf: string, options: ResolveOptions): ResolvedMotionLeaf
}
