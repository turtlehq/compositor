import {
	compileExpression,
	createMotionTree,
	formula,
} from '../motion/index.ts'
import type {
	CompiledExpression,
	MotionCause,
	MotionTier,
	ResolvedMotionLeaf,
} from '../motion/index.ts'

// ---------------------------------------------------------------------------
// Animation tree: inheriting leaves whose fields may be formula-core expressions.
// ---------------------------------------------------------------------------

const tree = createMotionTree({
	global: {
		enabled: true,
		durationMs: 280,
		curve: 'outExpo',
		style: 'slide',
		minRatio: 1,
		pointerOnly: false,
	},
	panes: {
		parent: 'global',
		curve: 'springLayout',
		pointerOnly: true,
		durationMs: formula('$mul($durationMs, $slowFactor)'),
	},
	panesMove: {
		parent: 'panes',
		reduced: 'disable',
		durationMs: formula('$round($durationMs)'),
	},
	tabs: {
		parent: 'global',
		durationMs: 170,
		curve: 'tab',
		pointerOnly: true,
	},
	tabsMove: {
		parent: 'tabs',
		reduced: 'disable',
		durationMs: formula('$round($mul($durationMs, 0.85))'),
	},
	tabsIn: {
		parent: 'tabs',
		style: 'popin',
		minRatio: 0.88,
		reduced: 'disable',
	},
	fadeSwitch: {
		parent: 'global',
		durationMs: 150,
		style: 'fade',
	},
})

const TREE_CODE = `global      dur 280 · outExpo · slide
panes       ← global · springLayout · pointerOnly
            durationMs = $mul($durationMs, $slowFactor)
panesMove   ← panes · reduced disable
            durationMs = $round($durationMs)
tabs        ← global · dur 170 · tab · pointerOnly
tabsMove    ← tabs · reduced disable
            durationMs = $round($mul($durationMs, 0.85))
tabsIn      ← tabs · popin · minRatio 0.88 · disable
fadeSwitch  ← global · dur 150 · fade`

// ---------------------------------------------------------------------------
// Per-frame channels: compiled once, edited live.
// ---------------------------------------------------------------------------

const CHANNEL_DEFS = [
	{
		key: 'paneX',
		label: '$x · pane.x',
		expr: '$lerp($from, $to, $bezier($t, 0.16, 1, 0.3, 1))',
	},
	{
		key: 'paneW',
		label: '$w · pane.w',
		expr: '$lerp($from, $to, $bezier($t, 0.16, 1, 0.3, 1))',
	},
	{
		key: 'pillX',
		label: '$pillX · tab pill',
		expr: '$lerp($from, $to, $spring($mul($t, $durationSec), 0.17, 1))',
	},
] as const

type ChannelKey = (typeof CHANNEL_DEFS)[number]['key']

const channels: Record<ChannelKey, CompiledExpression> = {
	paneX: compileExpression(CHANNEL_DEFS[0].expr),
	paneW: compileExpression(CHANNEL_DEFS[1].expr),
	pillX: compileExpression(CHANNEL_DEFS[2].expr),
}

// ---------------------------------------------------------------------------
// Stage geometry (abstract pixel space of the 760×420 stage).
// ---------------------------------------------------------------------------

type PaneId = 'main' | 'side'

interface Rect {
	x: number
	y: number
	w: number
	h: number
}

type Layout = Record<PaneId, Rect>

const LAYOUTS: [Layout, Layout] = [
	{
		main: { x: 12, y: 12, w: 466, h: 396 },
		side: { x: 490, y: 12, w: 258, h: 396 },
	},
	{
		main: { x: 12, y: 12, w: 356, h: 396 },
		side: { x: 380, y: 12, w: 368, h: 396 },
	},
]

const PILL_X = [6, 102] as const

function cloneRect(rect: Rect): Rect {
	return { x: rect.x, y: rect.y, w: rect.w, h: rect.h }
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
	const node = document.getElementById(id)
	if (!node) throw new Error(`missing #${id}`)
	return node as T
}

const paneMain = el('paneMain')
const paneSide = el('paneSide')
const pill = el('pill')
const toggleBtn = el<HTMLButtonElement>('toggleLayout')
const replayBtn = el<HTMLButtonElement>('replay')
const specList = el('specList')
const exprList = el('exprList')
const treeCode = el('treeCode')
const chipLeaf = el('chipLeaf')
const readoutText = el('readoutText')
const roMotion = el('roMotion')
const roCause = el('roCause')
const roDuration = el('roDuration')
const roT = el('roT')

const displayed: Layout = {
	main: cloneRect(LAYOUTS[0].main),
	side: cloneRect(LAYOUTS[0].side),
}

let layoutIndex = 0
let activeTab = 0
let motion: MotionTier = 'full'
let cause: MotionCause = 'pointer'
let slowFactor = 1
let currentPillX: number = PILL_X[0]
let activeLeaf: string = 'panesMove'
let frameError: string | null = null

interface PaneAnim {
	from: Rect
	to: Rect
	start: number
	duration: number
}

interface PillAnim {
	from: number
	to: number
	start: number
	duration: number
}

let paneAnims: Partial<Record<PaneId, PaneAnim>> = {}
let pillAnim: PillAnim | null = null
let rafId = 0

function resolveLeaf(leaf: string): ResolvedMotionLeaf {
	return tree.resolve(leaf, { motion, cause, vars: { slowFactor } })
}

function renderPanes(): void {
	const apply = (node: HTMLElement, rect: Rect) => {
		node.style.left = `${rect.x}px`
		node.style.top = `${rect.y}px`
		node.style.width = `${rect.w}px`
		node.style.height = `${rect.h}px`
	}
	apply(paneMain, displayed.main)
	apply(paneSide, displayed.side)
}

function renderPill(): void {
	pill.style.transform = `translateX(${currentPillX}px)`
}

function renderSpecs(): void {
	const rows = (['panesMove', 'tabsMove', 'tabsIn', 'fadeSwitch'] as const).map((leaf) => {
		const spec = resolveLeaf(leaf)
		const row = document.createElement('div')
		row.className = `spec${spec.enabled ? '' : ' off'}`
		const name = document.createElement('span')
		name.className = 'leaf'
		name.textContent = leaf
		const vals = document.createElement('span')
		vals.className = 'vals'
		vals.textContent = spec.enabled
			? `${spec.durationMs}ms · ${spec.curve}`
			: 'disabled'
		const meta = document.createElement('span')
		meta.className = 'meta'
		meta.textContent = `style=${spec.style} · minRatio=${spec.minRatio} · pointerOnly=${spec.pointerOnly} · reduced=${spec.reduced}`
		row.append(name, vals, meta)
		return row
	})
	specList.replaceChildren(...rows)
}

function renderReadout(t = 1): void {
	const spec = resolveLeaf(activeLeaf)
	chipLeaf.textContent = activeLeaf
	const err = frameError ? ` · ERR ${frameError}` : ''
	readoutText.textContent =
		`dur=${spec.durationMs}ms (${spec.curve}) · t=${t.toFixed(2)} · ` +
		`x=${displayed.main.x.toFixed(1)} · w=${displayed.main.w.toFixed(1)} · ` +
		`pillX=${currentPillX.toFixed(1)}${err}`
	roMotion.textContent = motion
	roCause.textContent = cause
	roDuration.textContent = `${spec.durationMs}ms`
	roT.textContent = t.toFixed(2)
}

function frameRecord(
	from: number,
	to: number,
	t: number,
	tSec: number,
	durationMs: number
): { record: Record<string, unknown> } {
	return {
		record: {
			from,
			to,
			t,
			tSec,
			durationMs,
			durationSec: durationMs / 1000,
			motion,
			cause,
		},
	}
}

function tick(now: number): void {
	rafId = 0
	let active = false
	let sampleT = 1
	frameError = null

	for (const id of ['main', 'side'] as const) {
		const anim = paneAnims[id]
		if (!anim) continue
		const elapsed = Math.max(0, now - anim.start)
		const t = anim.duration <= 0 ? 1 : Math.min(1, elapsed / anim.duration)
		const tSec = elapsed / 1000
		if (id === 'main') sampleT = t

		let x = anim.to.x
		let w = anim.to.w
		try {
			x = channels.paneX.evaluateNumber(
				frameRecord(anim.from.x, anim.to.x, t, tSec, anim.duration)
			)
			w = channels.paneW.evaluateNumber(
				frameRecord(anim.from.w, anim.to.w, t, tSec, anim.duration)
			)
		} catch (error) {
			frameError = error instanceof Error ? error.message : String(error)
		}
		if (!Number.isFinite(x)) x = anim.to.x
		if (!Number.isFinite(w)) w = anim.to.w

		if (t >= 1) {
			displayed[id] = cloneRect(anim.to)
			delete paneAnims[id]
		} else {
			displayed[id] = { x, y: anim.to.y, w, h: anim.to.h }
			active = true
		}
	}

	if (pillAnim) {
		const anim = pillAnim
		const elapsed = Math.max(0, now - anim.start)
		const t = anim.duration <= 0 ? 1 : Math.min(1, elapsed / anim.duration)
		const tSec = elapsed / 1000
		let nextX = anim.to
		try {
			nextX = channels.pillX.evaluateNumber(
				frameRecord(anim.from, anim.to, t, tSec, anim.duration)
			)
		} catch (error) {
			frameError = error instanceof Error ? error.message : String(error)
		}
		if (!Number.isFinite(nextX)) nextX = anim.to
		if (t >= 1) {
			currentPillX = anim.to
			pillAnim = null
		} else {
			currentPillX = nextX
			active = true
		}
	}

	renderPanes()
	renderPill()
	renderReadout(sampleT)
	if (active) rafId = requestAnimationFrame(tick)
}

function schedule(): void {
	if (!rafId) rafId = requestAnimationFrame(tick)
}

function snapAll(): void {
	if (rafId) {
		cancelAnimationFrame(rafId)
		rafId = 0
	}
	paneAnims = {}
	pillAnim = null
	frameError = null
	const target = LAYOUTS[layoutIndex]
	displayed.main = cloneRect(target.main)
	displayed.side = cloneRect(target.side)
	currentPillX = PILL_X[activeTab]
	renderPanes()
	renderPill()
}

function toggleLayout(): void {
	layoutIndex = layoutIndex === 0 ? 1 : 0
	activeLeaf = 'panesMove'
	const target = LAYOUTS[layoutIndex]
	const spec = resolveLeaf('panesMove')
	toggleBtn.textContent = layoutIndex === 0 ? 'Split 50/50' : 'Restore wide main'

	if (!spec.enabled || spec.durationMs <= 0) {
		snapAll()
		renderReadout(1)
		return
	}

	const now = performance.now()
	frameError = null
	paneAnims = {
		main: {
			from: cloneRect(displayed.main),
			to: cloneRect(target.main),
			start: now,
			duration: spec.durationMs,
		},
		side: {
			from: cloneRect(displayed.side),
			to: cloneRect(target.side),
			start: now,
			duration: spec.durationMs,
		},
	}
	schedule()
}

function selectTab(index: number): void {
	if (index === activeTab) return
	activeTab = index
	activeLeaf = 'tabsMove'
	for (const tab of document.querySelectorAll<HTMLElement>('.tab')) {
		tab.classList.toggle('active', Number(tab.dataset.tab) === index)
	}
	const spec = resolveLeaf('tabsMove')
	const to = PILL_X[index]

	if (!spec.enabled || spec.durationMs <= 0) {
		pillAnim = null
		currentPillX = to
		renderPill()
		renderReadout(1)
		return
	}

	frameError = null
	pillAnim = {
		from: currentPillX,
		to,
		start: performance.now(),
		duration: spec.durationMs,
	}
	schedule()
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

function wireSegmented(
	containerId: string,
	attr: string,
	onPick: (value: string) => void
): void {
	const container = el(containerId)
	container.addEventListener('click', (event) => {
		const target = (event.target as HTMLElement).closest<HTMLElement>(`[data-${attr}]`)
		if (!target) return
		for (const btn of container.querySelectorAll<HTMLElement>(`[data-${attr}]`)) {
			btn.classList.toggle('active', btn === target)
		}
		onPick(target.dataset[attr] ?? '')
	})
}

wireSegmented('motionSeg', 'motion', (value) => {
	motion = value as MotionTier
	snapAll()
	renderSpecs()
	renderReadout(1)
})

wireSegmented('causeSeg', 'cause', (value) => {
	cause = value as MotionCause
	snapAll()
	renderSpecs()
	renderReadout(1)
})

wireSegmented('slowSeg', 'slow', (value) => {
	slowFactor = Number(value) || 1
	snapAll()
	renderSpecs()
	renderReadout(1)
})

toggleBtn.addEventListener('click', toggleLayout)
replayBtn.addEventListener('click', () => {
	activeLeaf = 'panesMove'
	snapAll()
	renderReadout(1)
})

for (const tab of document.querySelectorAll<HTMLElement>('.tab')) {
	tab.addEventListener('click', () => selectTab(Number(tab.dataset.tab)))
}

// ---------------------------------------------------------------------------
// Live expression editors
// ---------------------------------------------------------------------------

for (const def of CHANNEL_DEFS) {
	const wrap = document.createElement('div')
	wrap.className = 'expr'

	const top = document.createElement('div')
	top.className = 'expr-top'
	const label = document.createElement('span')
	label.className = 'expr-label'
	label.textContent = def.label
	const status = document.createElement('span')
	status.className = 'expr-status ok'
	status.textContent = 'ok · parsed once'
	top.append(label, status)

	const input = document.createElement('textarea')
	input.value = def.expr
	input.spellcheck = false
	input.rows = 2
	input.setAttribute('aria-label', `${def.label} expression`)

	input.addEventListener('input', () => {
		try {
			channels[def.key] = compileExpression(input.value)
			input.classList.remove('invalid')
			status.className = 'expr-status ok'
			status.textContent = 'ok · parsed once'
		} catch (error) {
			input.classList.add('invalid')
			status.className = 'expr-status err'
			status.textContent =
				error instanceof Error ? error.message : String(error)
		}
	})

	wrap.append(top, input)
	exprList.append(wrap)
}

treeCode.textContent = TREE_CODE
renderSpecs()
renderPanes()
renderPill()
renderReadout(1)
