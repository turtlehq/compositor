<script lang="ts">
	import '../app.css';
	import '$lib/horizon-layout.css';
	import { createRawSnippet, mount, unmount, type Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import HorizonLayout from '$lib/HorizonLayout.svelte';
	import CanvasView from '$lib/figlib/CanvasView.svelte';
	import type { Id, LayoutConfig, View } from '$lib/types.js';

	function componentSnippet(component: unknown, props: Record<string, unknown> = {}): Snippet {
		return createRawSnippet(() => ({
			render: () => `<div class="hl-host"></div>`,
			setup: (element) => {
				const instance = mount(component as never, { target: element, props });
				return () => unmount(instance);
			}
		}));
	}

	function leaf(inner: string): Snippet {
		return createRawSnippet(() => ({ render: () => `<div class="figlib-about">${inner}</div>` }));
	}

	let config = $state<LayoutConfig>({
		root: {
			direction: 'horizontal',
			views: [
				{ tabs: ['canvas'], activeTabIndex: 0 },
				{ tabs: ['about'], activeTabIndex: 0 }
			],
			splitPoints: [0.74]
		}
	});

	const views = new SvelteMap<Id, View>([
		[
			'canvas',
			{
				title: 'figlib canvas',
				snippet: componentSnippet(CanvasView)
			}
		],
		[
			'about',
			{
				title: 'About',
				snippet: leaf(`
					<h2>figlib</h2>
					<p>An extensible, chrome-free design canvas over FigCraft's headless engine and renderer.
					The pane supplies the chrome; the canvas supplies only pixels, pointer handling, and overlay geometry.</p>
					<h3>Try it</h3>
					<ul>
						<li><kbd>V</kbd> Move · <kbd>R</kbd> Rectangle · <kbd>O</kbd> Ellipse · <kbd>H</kbd> Hand</li>
						<li>Drag on the canvas to draw or move a shape.</li>
						<li>Scroll to pan; <kbd>⌘</kbd>/<kbd>Ctrl</kbd> + scroll to zoom around the pointer.</li>
						<li>Hold <kbd>Space</kbd> for the Hand tool while held.</li>
						<li><kbd>⌘</kbd>/<kbd>Ctrl</kbd> + <kbd>Z</kbd> undo · add <kbd>Shift</kbd> to redo.</li>
					</ul>
					<p>The toolbar at the bottom of the canvas is host chrome from this Svelte view, not part of figlib.
					Drag the gutter to resize the pane, or pop the canvas into its own window.</p>
				`)
			}
		]
	]);
</script>

<svelte:head>
	<title>figlib canvas · HorizonLayout</title>
</svelte:head>

<div class="figlib-page">
	<HorizonLayout bind:config {views} surface="flush" cardContentInset={false} />
</div>

<style>
	.figlib-page {
		display: flex;
		width: 100vw;
		height: 100dvh;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		background: var(--hl-bg);
	}

	.figlib-page :global(> .horizon-layout) {
		flex: 1 1 auto;
		min-width: 0;
		min-height: 0;
	}

	:global(.figlib-about) {
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		overflow: auto;
		padding: 14px 16px;
		color: var(--hl-fg);
		font-size: 0.8rem;
		line-height: 1.55;
		background: var(--hl-layer-3);
	}

	:global(.figlib-about h2) {
		margin: 0 0 6px;
		font-size: 1.05rem;
		font-weight: 600;
	}

	:global(.figlib-about h3) {
		margin: 16px 0 6px;
		font-size: 0.78rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--hl-muted);
	}

	:global(.figlib-about p) {
		margin: 0 0 10px;
		color: var(--hl-muted);
	}

	:global(.figlib-about ul) {
		margin: 0 0 12px;
		padding-left: 18px;
		color: var(--hl-fg);
	}

	:global(.figlib-about li) {
		margin-bottom: 5px;
	}

	:global(.figlib-about kbd) {
		display: inline-block;
		min-width: 1.4em;
		padding: 1px 5px;
		text-align: center;
		font: inherit;
		font-size: 0.72rem;
		line-height: 1.4;
		color: var(--hl-fg);
		background: var(--hl-layer-3-muted);
		border: 1px solid var(--hl-border-subtle);
		border-radius: max(calc(var(--hl-radius) - 1px), 2px);
	}
</style>
