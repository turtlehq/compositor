<script lang="ts">
	// Host-side demo of figlib inside a HorizonLayout pane: the canvas itself has no chrome;
	// the small toolbar below is this host's own, not part of figlib.
	import { onMount } from 'svelte';
	import init, { FigCanvas } from './pkg/figlib.js';

	interface ScreenPoint {
		x: number;
		y: number;
	}
	interface ScreenRect {
		x0: number;
		y0: number;
		x1: number;
		y1: number;
	}
	interface ScreenGuide {
		a: ScreenPoint;
		b: ScreenPoint;
		label: string | null;
		dashed: boolean;
	}
	interface Overlay {
		selection: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] | null;
		marquee: ScreenRect | null;
		guides: ScreenGuide[];
		cursor: unknown;
	}
	interface Camera {
		cx: number;
		cy: number;
		zoom: number;
		width: number;
		height: number;
	}

	const TOOLS = [
		{ id: 'move', label: 'Move', key: 'V' },
		{ id: 'rectangle', label: 'Rect', key: 'R' },
		{ id: 'ellipse', label: 'Ellipse', key: 'O' },
		{ id: 'hand', label: 'Hand', key: 'H' }
	] as const;
	type ToolId = (typeof TOOLS)[number]['id'];

	let host: HTMLDivElement;
	let canvasEl: HTMLCanvasElement;
	let ctx: CanvasRenderingContext2D | null = null;
	let fig: FigCanvas | null = null;
	let observer: ResizeObserver | null = null;
	let raf = 0;
	let pointerDown = false;
	let previousTool: ToolId = 'move';
	let spaceHeld = $state(false);
	let mounted = false;

	let ready = $state(false);
	let error = $state<string | null>(null);
	let tool = $state<ToolId>('move');
	let zoom = $state(1);
	let size = $state({ w: 800, h: 600 });
	let overlay = $state<Overlay>({ selection: null, marquee: null, guides: [], cursor: null });

	function message(err: unknown): string {
		return err instanceof Error ? err.message : String(err);
	}

	function scheduleDraw() {
		if (!mounted || raf) return;
		raf = requestAnimationFrame(() => {
			raf = 0;
			draw();
		});
	}

	function draw() {
		if (!fig || !ctx || !canvasEl) return;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		try {
			const camera = JSON.parse(fig.camera_json()) as Camera;
			const w = Math.max(1, Math.round(camera.width * dpr));
			const h = Math.max(1, Math.round(camera.height * dpr));
			if (canvasEl.width !== w || canvasEl.height !== h) {
				canvasEl.width = w;
				canvasEl.height = h;
			}
			const rgba = fig.render_rgba(dpr);
			const pixels = new Uint8ClampedArray(rgba.length);
			pixels.set(rgba);
			ctx.putImageData(new ImageData(pixels, w, h), 0, 0);
			zoom = camera.zoom;
			overlay = JSON.parse(fig.overlay_json()) as Overlay;
		} catch (err) {
			error = message(err);
		}
	}

	function measure() {
		if (!host) return;
		const rect = host.getBoundingClientRect();
		const w = Math.max(1, Math.round(rect.width));
		const h = Math.max(1, Math.round(rect.height));
		if (size.w === w && size.h === h && fig) return;
		size = { w, h };
		if (!fig) return;
		try {
			fig.set_viewport(w, h);
		} catch (err) {
			error = message(err);
		}
		scheduleDraw();
	}

	function seedDemoShapes(w: number, h: number) {
		if (!fig) return;
		const drawShape = (
			shape: 'rectangle' | 'ellipse',
			x0: number,
			y0: number,
			x1: number,
			y1: number
		) => {
			fig?.set_tool(shape);
			fig?.pointer('down', x0, y0, false, false, false, false, false);
			fig?.pointer('move', x1, y1, false, false, false, false, false);
			fig?.pointer('up', x1, y1, false, false, false, false, false);
		};
		drawShape('rectangle', w * 0.14, h * 0.2, w * 0.4, h * 0.5);
		drawShape('ellipse', w * 0.48, h * 0.18, w * 0.78, h * 0.48);
		fig.set_tool('move');
		tool = 'move';
	}

	function setTool(id: ToolId) {
		if (!fig) return;
		try {
			fig.set_tool(id);
			tool = id;
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function undo() {
		if (!fig) return;
		try {
			fig.undo();
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function redo() {
		if (!fig) return;
		try {
			fig.redo();
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function sendPointer(kind: 'down' | 'move' | 'up' | 'hover' | 'doubleclick', e: PointerEvent) {
		if (!fig || !canvasEl) return;
		const rect = canvasEl.getBoundingClientRect();
		const x = e.clientX - rect.left;
		const y = e.clientY - rect.top;
		const pressure = e.pointerType === 'pen' ? e.pressure : undefined;
		fig.pointer(kind, x, y, e.shiftKey, e.altKey, e.metaKey, e.ctrlKey, spaceHeld, pressure);
	}

	function onPointerDown(e: PointerEvent) {
		if (!fig || e.button !== 0) return;
		e.preventDefault();
		canvasEl.setPointerCapture(e.pointerId);
		pointerDown = true;
		try {
			sendPointer('down', e);
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function onPointerMove(e: PointerEvent) {
		if (!fig) return;
		try {
			sendPointer(pointerDown ? 'move' : 'hover', e);
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function onPointerUp(e: PointerEvent) {
		if (!fig || !pointerDown) return;
		pointerDown = false;
		if (canvasEl.hasPointerCapture(e.pointerId)) {
			canvasEl.releasePointerCapture(e.pointerId);
		}
		try {
			sendPointer('up', e);
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function onPointerLeave() {
		if (!fig || pointerDown) return;
		fig.pointer_left();
		scheduleDraw();
	}

	function onDoubleClick(e: MouseEvent) {
		if (!fig) return;
		try {
			sendPointer('doubleclick', e as PointerEvent);
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function onWheel(e: WheelEvent) {
		if (!fig || !canvasEl) return;
		e.preventDefault();
		const rect = canvasEl.getBoundingClientRect();
		const x = e.clientX - rect.left;
		const y = e.clientY - rect.top;
		try {
			if (e.ctrlKey || e.metaKey) {
				fig.zoom_by(x, y, Math.exp(-e.deltaY * 0.002));
			} else {
				fig.scroll(-e.deltaX, -e.deltaY, e.shiftKey);
			}
			scheduleDraw();
		} catch (err) {
			error = message(err);
		}
	}

	function isTyping(target: EventTarget | null): boolean {
		return (
			target instanceof HTMLElement &&
			target.closest('input, textarea, select, [contenteditable="true"]') !== null
		);
	}

	function onKeyDown(e: KeyboardEvent) {
		if (isTyping(e.target)) return;
		const mod = e.metaKey || e.ctrlKey;
		if (mod && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			if (e.shiftKey) redo();
			else undo();
			return;
		}
		if (e.code === 'Space') {
			e.preventDefault();
			if (!spaceHeld) {
				spaceHeld = true;
				previousTool = tool;
				setTool('hand');
			}
			return;
		}
		if (mod || e.altKey) return;
		const key = e.key.toLowerCase();
		const match = TOOLS.find((t) => t.key.toLowerCase() === key);
		if (match) {
			e.preventDefault();
			setTool(match.id);
		}
	}

	function onKeyUp(e: KeyboardEvent) {
		if (e.code === 'Space' && spaceHeld) {
			e.preventDefault();
			spaceHeld = false;
			setTool(previousTool);
		}
	}

	onMount(() => {
		mounted = true;
		let cancelled = false;

		(async () => {
			try {
				await init();
				if (cancelled || !host || !canvasEl) return;
				ctx = canvasEl.getContext('2d', { alpha: false });
				if (!ctx) throw new Error('2D canvas context unavailable');
				const rect = host.getBoundingClientRect();
				const w = Math.max(1, Math.round(rect.width || 800));
				const h = Math.max(1, Math.round(rect.height || 600));
				size = { w, h };
				fig = new FigCanvas(w, h);
				seedDemoShapes(w, h);
				host.addEventListener('wheel', onWheel, { passive: false });
				observer = new ResizeObserver(measure);
				observer.observe(host);
				ready = true;
				scheduleDraw();
			} catch (err) {
				error = message(err);
			}
		})();

		return () => {
			cancelled = true;
			mounted = false;
			if (raf) cancelAnimationFrame(raf);
			observer?.disconnect();
			observer = null;
			host?.removeEventListener('wheel', onWheel);
			fig?.free();
			fig = null;
			ctx = null;
		};
	});
</script>

<svelte:window onkeydown={onKeyDown} onkeyup={onKeyUp} />

<div class="figlib" bind:this={host} data-tool={tool}>
	<canvas
		bind:this={canvasEl}
		class="figlib__surface"
		tabindex="0"
		aria-label="Design canvas. Choose a tool from the toolbar; drag to draw or move."
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerUp}
		onpointerleave={onPointerLeave}
		ondblclick={onDoubleClick}
		oncontextmenu={(e) => e.preventDefault()}
	></canvas>

	<svg
		class="figlib__overlay"
		viewBox={`0 0 ${size.w} ${size.h}`}
		preserveAspectRatio="none"
		aria-hidden="true"
	>
		{#if overlay.selection}
			{@const quad = overlay.selection}
			<polygon class="figlib__selection" points={quad.map((p) => `${p.x},${p.y}`).join(' ')} />
			{#each quad as corner, i (i)}
				<rect
					class="figlib__handle"
					x={corner.x - 3.5}
					y={corner.y - 3.5}
					width="7"
					height="7"
					rx="1"
				/>
			{/each}
		{/if}
		{#if overlay.marquee}
			{@const m = overlay.marquee}
			<rect class="figlib__marquee" x={m.x0} y={m.y0} width={m.x1 - m.x0} height={m.y1 - m.y0} />
		{/if}
		{#each overlay.guides as guide, i (i)}
			<line
				class="figlib__guide"
				class:is-dashed={guide.dashed}
				x1={guide.a.x}
				y1={guide.a.y}
				x2={guide.b.x}
				y2={guide.b.y}
			/>
			{#if guide.label}
				<text
					class="figlib__guide-label"
					x={(guide.a.x + guide.b.x) / 2 + 6}
					y={(guide.a.y + guide.b.y) / 2 - 6}
				>
					{guide.label}
				</text>
			{/if}
		{/each}
	</svg>

	{#if !ready && !error}
		<div class="figlib__status">Loading canvas…</div>
	{/if}
	{#if error}
		<div class="figlib__status figlib__status--error" role="alert">{error}</div>
	{/if}

	<div class="figlib__bar" role="toolbar" aria-label="Canvas tools">
		{#each TOOLS as item (item.id)}
			<button
				type="button"
				class="figlib__tool"
				class:is-active={tool === item.id}
				aria-pressed={tool === item.id}
				aria-label={`${item.label} (${item.key})`}
				title={`${item.label} · ${item.key}`}
				disabled={!ready}
				onclick={() => setTool(item.id)}
			>
				{item.label}
			</button>
		{/each}
		<span class="figlib__sep" aria-hidden="true"></span>
		<button
			type="button"
			class="figlib__tool"
			aria-label="Undo (Cmd/Ctrl+Z)"
			title="Undo · Cmd/Ctrl+Z"
			disabled={!ready}
			onclick={undo}
		>
			Undo
		</button>
		<button
			type="button"
			class="figlib__tool"
			aria-label="Redo (Shift+Cmd/Ctrl+Z)"
			title="Redo · Shift+Cmd/Ctrl+Z"
			disabled={!ready}
			onclick={redo}
		>
			Redo
		</button>
		<span class="figlib__zoom" aria-label={`Zoom ${Math.round(zoom * 100)} percent`}>
			{Math.round(zoom * 100)}%
		</span>
	</div>
</div>

<style>
	.figlib {
		position: relative;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		background: var(--hl-layer-3);
		user-select: none;
		-webkit-user-select: none;
	}

	.figlib__surface {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		outline: none;
		cursor: default;
	}

	.figlib[data-tool='rectangle'] .figlib__surface,
	.figlib[data-tool='ellipse'] .figlib__surface {
		cursor: crosshair;
	}

	.figlib[data-tool='hand'] .figlib__surface {
		cursor: grab;
	}

	.figlib__surface:focus-visible {
		outline: 2px solid var(--hl-local-accent);
		outline-offset: -2px;
	}

	.figlib__overlay {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		overflow: visible;
	}

	.figlib__selection {
		fill: color-mix(in srgb, var(--hl-theme-accent) 6%, transparent);
		stroke: var(--hl-local-accent);
		stroke-width: 1.5;
		vector-effect: non-scaling-stroke;
	}

	.figlib__handle {
		fill: var(--hl-layer-3);
		stroke: var(--hl-local-accent);
		stroke-width: 1.25;
		vector-effect: non-scaling-stroke;
	}

	.figlib__marquee {
		fill: color-mix(in srgb, var(--hl-local-accent) 10%, transparent);
		stroke: var(--hl-local-accent);
		stroke-width: 1;
		stroke-dasharray: 4 3;
		vector-effect: non-scaling-stroke;
	}

	.figlib__guide {
		stroke: var(--hl-local-accent);
		stroke-width: 1;
		opacity: 0.9;
		vector-effect: non-scaling-stroke;
	}

	.figlib__guide.is-dashed {
		stroke-dasharray: 4 3;
	}

	.figlib__guide-label {
		fill: var(--hl-local-accent);
		font-size: 11px;
		font-weight: 600;
		paint-order: stroke;
		stroke: var(--hl-layer-3);
		stroke-width: 3px;
		stroke-linejoin: round;
	}

	.figlib__status {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 1rem;
		text-align: center;
		color: var(--hl-muted);
		font-size: 0.8rem;
		pointer-events: none;
		background: color-mix(in srgb, var(--hl-layer-3) 82%, transparent);
	}

	.figlib__status--error {
		color: var(--hl-tone-danger);
	}

	.figlib__bar {
		position: absolute;
		left: 50%;
		bottom: 10px;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 2px;
		max-width: calc(100% - 20px);
		padding: 3px;
		border: 1px solid var(--hl-border-subtle);
		border-radius: var(--hl-radius);
		background: var(--hl-layer-3);
		white-space: nowrap;
	}

	.figlib__tool {
		appearance: none;
		border: 1px solid transparent;
		border-radius: max(calc(var(--hl-radius) - 1px), 2px);
		background: transparent;
		color: var(--hl-muted);
		padding: 5px 7px;
		font: inherit;
		font-size: 0.7rem;
		line-height: 1;
		cursor: pointer;
		transition:
			color var(--hl-motion-dur-fast) var(--hl-motion-ease),
			background var(--hl-motion-dur-fast) var(--hl-motion-ease);
	}

	.figlib__tool:hover:not(:disabled) {
		color: var(--hl-fg);
		background: var(--hl-layer-3-hover);
	}

	.figlib__tool.is-active {
		color: var(--hl-fg);
		background: color-mix(in srgb, var(--hl-local-accent) 16%, var(--hl-layer-3));
		border-color: color-mix(in srgb, var(--hl-local-accent) 40%, transparent);
	}

	.figlib__tool:focus-visible {
		outline: 2px solid var(--hl-local-accent);
		outline-offset: 1px;
	}

	.figlib__tool:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.figlib__sep {
		width: 1px;
		height: 16px;
		margin: 0 3px;
		background: var(--hl-border-subtle);
		flex: 0 0 auto;
	}

	.figlib__zoom {
		min-width: 40px;
		padding: 0 6px;
		text-align: center;
		font-variant-numeric: tabular-nums;
		font-size: 0.7rem;
		color: var(--hl-muted);
	}
</style>
