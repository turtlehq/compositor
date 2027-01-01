import type { EvalContextV1 } from '../formula-core/context.ts'
import { createExpressionCompiler } from './evaluate.ts'
import type {
	CompiledExpression,
	MotionBuiltinRegistry,
	MotionLeafDefinition,
	MotionLeafFields,
	MotionTree,
	MotionTreeDefinition,
	ReducedBehavior,
	ResolveOptions,
	ResolvedMotionLeaf,
} from './types.ts'
import { isFormula } from './types.ts'
import { MOTION_REGISTRY_V1 } from './registry.ts'

const FIELD_KEYS = [
	'enabled',
	'durationMs',
	'curve',
	'style',
	'minRatio',
	'pointerOnly',
	'reduced',
] as const

type FieldKey = (typeof FIELD_KEYS)[number]

const DEFAULTS: MotionLeafFields = {
	enabled: true,
	durationMs: 280,
	curve: 'outExpo',
	style: 'slide',
	minRatio: 1,
	pointerOnly: false,
	reduced: 'shorten',
}

const REDUCED_MAX_DURATION_MS = 80

type CompiledField =
	| { kind: 'literal'; value: unknown }
	| { kind: 'formula'; expr: CompiledExpression }

interface CompiledLeaf {
	parent: string | null
	fields: Partial<Record<FieldKey, CompiledField>>
}

function asFiniteNumber(field: string, value: unknown): number {
	const n = Number(value)
	if (!Number.isFinite(n)) {
		throw new Error(`Motion field ${field} must evaluate to a finite number, got ${String(value)}`)
	}
	return n
}

function normalizeField(field: FieldKey, value: unknown): unknown {
	switch (field) {
		case 'enabled':
		case 'pointerOnly':
			return Boolean(value)
		case 'durationMs': {
			const n = asFiniteNumber(field, value)
			if (n < 0) throw new Error(`Motion field durationMs must be >= 0, got ${n}`)
			return n
		}
		case 'minRatio': {
			const n = asFiniteNumber(field, value)
			if (n < 0 || n > 1) throw new Error(`Motion field minRatio must be in [0, 1], got ${n}`)
			return n
		}
		case 'curve':
		case 'style':
			return String(value)
		case 'reduced': {
			if (value !== 'disable' && value !== 'shorten') {
				throw new Error(`Motion field reduced must be "disable" or "shorten", got ${String(value)}`)
			}
			return value satisfies ReducedBehavior
		}
	}
}

/**
 * Build an inheriting animation tree whose fields may be formula-core expressions.
 * Every formula is parsed once here; evaluation per resolve is an AST walk.
 *
 * Formula context:
 *   - external: `$motion`, `$cause`, plus `options.vars`
 *   - inherited fields from the parent chain: `$enabled`, `$durationMs`, `$curve`,
 *     `$style`, `$minRatio`, `$pointerOnly`, `$reduced`
 * A formula in a leaf sees the values inherited from its ancestors (same-leaf formulas
 * do not see each other), matching horizon's leaf -> parent -> global override order.
 */
export function createMotionTree(
	definition: MotionTreeDefinition,
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V1
): MotionTree {
	if (!definition.global) throw new Error('Motion tree requires a global leaf')
	const compiler = createExpressionCompiler(registry)

	const keys = Object.keys(definition)
	const compiled = new Map<string, CompiledLeaf>()
	let compiledFormulaCount = 0

	for (const leaf of keys) {
		const def = definition[leaf] as MotionLeafDefinition
		const parent =
			leaf === 'global' ? null : (def.parent ?? (leaf === 'global' ? null : 'global'))
		if (parent !== null && !definition[parent]) {
			throw new Error(`Motion leaf ${leaf} references missing parent ${parent}`)
		}
		const fields: CompiledLeaf['fields'] = {}
		for (const [key, value] of Object.entries(def)) {
			if (key === 'parent') continue
			if (!(FIELD_KEYS as readonly string[]).includes(key)) {
				throw new Error(`Motion leaf ${leaf} has unknown field ${key}`)
			}
			const field = key as FieldKey
			if (isFormula(value)) {
				fields[field] = { kind: 'formula', expr: compiler.compile(value.expr) }
				compiledFormulaCount++
			} else {
				fields[field] = { kind: 'literal', value }
			}
		}
		compiled.set(leaf, { parent, fields })
	}

	// Cycle check.
	for (const leaf of keys) {
		const seen = new Set<string>()
		let cur: string | null = leaf
		while (cur !== null) {
			if (seen.has(cur)) throw new Error(`Motion tree parent cycle at ${leaf}`)
			seen.add(cur)
			cur = compiled.get(cur)?.parent ?? null
		}
	}

	function chainFor(leaf: string): string[] {
		const chain: string[] = []
		let cur: string | null = leaf
		while (cur !== null) {
			chain.push(cur)
			cur = compiled.get(cur)?.parent ?? null
		}
		return chain.reverse()
	}

	function resolve(leaf: string, options: ResolveOptions): ResolvedMotionLeaf {
		const source = compiled.get(leaf)
		if (!source) throw new Error(`Unknown motion leaf ${leaf}`)

		const effectiveCause = options.cause ?? 'pointer'
		const fields: MotionLeafFields = { ...DEFAULTS }
		const chain = chainFor(leaf)

		for (const id of chain) {
			const node = compiled.get(id)!
			const ctxRecord: Record<string, unknown> = {
				...(options.vars ?? {}),
				...fields,
				motion: options.motion,
				cause: effectiveCause,
			}
			const ctx: EvalContextV1 = { record: ctxRecord }
			const next: MotionLeafFields = { ...fields }
			for (const key of FIELD_KEYS) {
				const field = node.fields[key]
				if (field === undefined) continue
				const raw = field.kind === 'formula' ? field.expr.evaluate(ctx) : field.value
				const value = normalizeField(key, raw)
				switch (key) {
					case 'enabled':
						next.enabled = value as boolean
						break
					case 'durationMs':
						next.durationMs = value as number
						break
					case 'curve':
						next.curve = value as string
						break
					case 'style':
						next.style = value as string
						break
					case 'minRatio':
						next.minRatio = value as number
						break
					case 'pointerOnly':
						next.pointerOnly = value as boolean
						break
					case 'reduced':
						next.reduced = value as ReducedBehavior
						break
				}
			}
			Object.assign(fields, next)
			const override = options.overrides?.[id]
			if (override) {
				for (const key of FIELD_KEYS) {
					const raw = override[key]
					if (raw === undefined) continue
					;(fields as Record<FieldKey, unknown>)[key] = normalizeField(key, raw)
				}
			}
		}

		if (
			options.motion === 'none' ||
			!fields.enabled ||
			(fields.pointerOnly && effectiveCause === 'keyboard')
		) {
			return {
				leaf,
				...fields,
				enabled: false,
				durationMs: 0,
				style: 'none',
				minRatio: 1,
			}
		}

		if (options.motion === 'reduced') {
			if (fields.reduced === 'disable') {
				return {
					leaf,
					...fields,
					enabled: false,
					durationMs: 0,
					style: 'none',
					minRatio: 1,
				}
			}
			return {
				leaf,
				...fields,
				enabled: true,
				durationMs: Math.min(REDUCED_MAX_DURATION_MS, fields.durationMs),
				curve: 'outExpo',
				style: 'fade',
				minRatio: 1,
			}
		}

		return { leaf, ...fields }
	}

	return {
		leafIds: keys,
		compiledFormulaCount,
		resolve,
	}
}
