import type { EvalContextV1 } from '../formula-core/context.ts'
import { compileChannelGroup } from '../motion/channels.ts'
import type { CompiledChannels } from '../motion/channels.ts'
import { createExpressionCompiler } from '../motion/evaluate.ts'
import { MOTION_REGISTRY_V2 } from '../motion/registry.ts'
import type { MotionBuiltinRegistry } from '../motion/types.ts'
import type { Rect } from './sheet.ts'

/**
 * Formula-derived geometry for Horizon. The host still traverses the split tree
 * and supplies solved pane rects/options; formulas derive the scalar projections
 * (derived tokens, content rect, inset ladder).
 */
export const HORIZON_GEOMETRY_FORMULAS = {
	tokens: {
		paneInset: '$add($borderWidth, $panePadding)',
		paneRadius: '$add($wellRadius, $gap)',
		workspaceRadius: '$add($add($wellRadius, $gap), $gap)',
	},
	content: (() => {
		const insetX = '$add($add($borderWidth, $panePadding), $contentInsetSide)'
		const topHeader = '$if($gt($tabBarHeight, 0), $add($tabBarHeight, $headerGap), 0)'
		const toolbarInset = '$if($gt($toolbarHeight, 0), $add($toolbarHeight, $headerGap), 0)'
		const insetTop = `$add($add($add($borderWidth, $panePadding), ${topHeader}), ${toolbarInset})`
		const insetBottom = '$add($add($borderWidth, $panePadding), $contentInsetBottom)'
		return {
			x: `$add($paneX, ${insetX})`,
			y: `$add($paneY, ${insetTop})`,
			w: `$max(0, $sub($paneW, $mul(2, ${insetX})))`,
			h: `$max(0, $sub($sub($paneH, ${insetTop}), ${insetBottom}))`,
		}
	})(),
} as const

export interface HorizonGeometrySheet {
	readonly registryVersion: string
	readonly formulaCount: number
	readonly tokens: CompiledChannels
	readonly content: CompiledChannels
}

export function createHorizonGeometrySheet(
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V2
): HorizonGeometrySheet {
	const compiler = createExpressionCompiler(registry)
	const tokens = compileChannelGroup(compiler, HORIZON_GEOMETRY_FORMULAS.tokens)
	const content = compileChannelGroup(compiler, HORIZON_GEOMETRY_FORMULAS.content)
	return {
		registryVersion: registry.version,
		formulaCount: compiler.size,
		tokens,
		content,
	}
}

export interface ContentFormulaOptions {
	panePadding?: number
	borderWidth?: number
	tabBarHeight?: number
	headerGap?: number
	toolbarHeight?: number
	contentInsetSide?: number
	contentInsetBottom?: number
}

export function contentRecord(
	pane: Rect,
	opts: ContentFormulaOptions = {}
): EvalContextV1 {
	return {
		record: {
			paneX: pane.x,
			paneY: pane.y,
			paneW: pane.w,
			paneH: pane.h,
			panePadding: opts.panePadding ?? 6,
			borderWidth: opts.borderWidth ?? 1,
			tabBarHeight: opts.tabBarHeight ?? 28,
			headerGap: opts.headerGap ?? 6,
			toolbarHeight: opts.toolbarHeight ?? 0,
			contentInsetSide: opts.contentInsetSide ?? 0,
			contentInsetBottom: opts.contentInsetBottom ?? 0,
		},
	}
}

export function sampleContentRect(
	sheet: HorizonGeometrySheet,
	pane: Rect,
	opts: ContentFormulaOptions = {}
): Rect {
	const out = sheet.content.sampleNumbers(contentRecord(pane, opts))
	return { x: out.x, y: out.y, w: out.w, h: out.h }
}

export interface HorizonTokenInputs {
	wellRadius?: number
	gap?: number
	borderWidth?: number
	panePadding?: number
}

export function tokenRecord(inputs: HorizonTokenInputs = {}): EvalContextV1 {
	return {
		record: {
			wellRadius: inputs.wellRadius ?? 4,
			gap: inputs.gap ?? 6,
			borderWidth: inputs.borderWidth ?? 1,
			panePadding: inputs.panePadding ?? 6,
		},
	}
}

export function sampleDerivedTokens(
	sheet: HorizonGeometrySheet,
	inputs: HorizonTokenInputs = {}
): { paneInset: number; paneRadius: number; workspaceRadius: number } {
	const out = sheet.tokens.sampleNumbers(tokenRecord(inputs))
	return {
		paneInset: out.paneInset,
		paneRadius: out.paneRadius,
		workspaceRadius: out.workspaceRadius,
	}
}
