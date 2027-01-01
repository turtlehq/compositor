<!--
  Svelte counterpart to trl-36-doc-artifact-sample.html.
  Not runnable standalone: mount from compositor or packages/svelte-qml/examples
  once TRL-38 ships Trace / CodeBlock primitives.

  Today: import Button, Collapsible from src/ui; apply theme via parent
  data-hl-inset-layers on a wrapper so --hl-* tokens resolve from horizon-layout.css.
-->
<script>
	/** @type {{ title?: string }} */
	let { title = 'Layer-2 doc artifact · sample' } = $props();

	const traceSteps = [
		'Portable aids: HTML + tokens from docs/artifacts/ without a build.',
		'Product fidelity: Svelte uses real Trace, Carousel after TRL-38.',
		'Marketing site: ingest ADR/MD later; chrome stays shared.'
	];
</script>

<!-- Aid chrome (brand page) would wrap this; stage uses Horizon classes only. -->
<div class="stage-wrap" data-hl-inset-layers="true">
	<aside class="stage">
		<header class="status">
			<span class="dot"></span>
			<span class="title">Horizon Stage</span>
			<span class="sep">·</span>
			<span>Doc surface</span>
		</header>

		<div class="body">
			<section class="pane">
				<div class="tabbar" role="tablist">
					<span class="tab muted">Workspace</span>
					<span class="tab active" role="tab" aria-selected="true">Architecture</span>
					<span class="tab muted">+</span>
				</div>
				<div class="pane-body">
					<p class="flow-title">Where artifacts live in the stack</p>
					<div class="flow">
						{#each ['App.svelte', 'compiler', 'shadow tree', 'renderer', 'window'] as label, i}
							<div class="node" class:hot={i === 3}>
								<strong>{label}</strong>
							</div>
						{/each}
					</div>
					<p class="annotation">same --hl-accent path emphasis as HTML sample</p>
				</div>
			</section>

			<section class="pane doc">
				<div class="tabbar">
					<span class="tab active">Explain</span>
					<span class="tab muted">Code</span>
				</div>
				<div class="pane-body">
					<h2>{title}</h2>
					<div class="bubble">Should doc artifacts be HTML or Svelte?</div>
					<!-- TRL-38: replace with <Trace steps={traceSteps} /> -->
					<details class="trace" open>
						<summary>Researched in {traceSteps.length} steps</summary>
						<ol>
							{#each traceSteps as step, i}
								<li><strong>Step {i + 1}.</strong> {step}</li>
							{/each}
						</ol>
					</details>
					<p class="answer">
						HTML for durable ADR aids now; promote to this component when layer-2 kit lands.
					</p>
				</div>
			</section>
		</div>
	</aside>
</div>

<style>
	/* Mirror sample HTML; in-product, delete block and use horizon-layout.css */
	.stage-wrap {
		background: var(--hl-layer-0);
		border: 1px solid var(--hl-border-subtle);
		border-radius: calc(var(--hl-radius) + var(--hl-pad, 6px));
		padding: var(--hl-pad, 6px);
	}
	.stage {
		display: grid;
		grid-template-rows: auto 1fr;
		min-height: 420px;
		background: var(--hl-layer-0);
	}
	.status {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: var(--hl-pad, 6px) var(--hl-pad, 6px) 0;
		font: 11px var(--font-mono, ui-monospace);
		color: var(--hl-muted);
	}
	.status .dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--hl-accent);
	}
	.status .title {
		color: var(--hl-fg);
	}
	.body {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-pad, 6px);
		padding: var(--hl-pad, 6px);
		min-height: 0;
	}
	.pane {
		display: flex;
		flex-direction: column;
		background: var(--hl-layer-2);
		border: 1px solid var(--hl-border-subtle);
		border-radius: var(--hl-radius);
		min-height: 0;
	}
	.tabbar {
		display: flex;
		gap: var(--hl-tab-gap, 4px);
		padding: 5px 6px 0;
	}
	.tab {
		font: 11.5px var(--font-mono, ui-monospace);
		padding: 6px 10px;
		border-radius: var(--hl-radius);
		color: var(--hl-muted);
	}
	.tab.muted {
		background: var(--hl-layer-3-muted);
		border: 1px solid var(--hl-border-subtle);
	}
	.tab.active {
		background: var(--hl-tab-active-bg);
		color: var(--hl-fg);
		border: 1px solid var(--hl-border-subtle);
	}
	.pane-body {
		flex: 1;
		background: var(--hl-layer-3);
		border-top: 1px solid var(--hl-border-subtle);
		padding: 14px 16px;
	}
	.flow-title {
		font: 11px var(--font-mono, ui-monospace);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--hl-muted);
	}
	.flow {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 6px;
		margin-top: 10px;
	}
	.node {
		font: 10px var(--font-mono, ui-monospace);
		text-align: center;
		padding: 8px 4px;
		border: 1px dashed var(--hl-border-subtle);
		border-radius: var(--hl-radius);
		color: var(--hl-muted);
	}
	.node strong {
		display: block;
		color: var(--hl-fg);
	}
	.node.hot {
		border-style: solid;
		border-color: var(--hl-accent);
	}
	.annotation {
		font: 11px var(--font-mono, ui-monospace);
		color: var(--hl-accent);
		margin-top: 10px;
	}
	.bubble {
		margin: 10px 0;
		padding: 10px 12px;
		background: var(--hl-layer-2);
		border: 1px solid var(--hl-border-subtle);
		border-radius: var(--hl-radius);
		font-size: 13px;
		color: var(--hl-fg);
	}
	.trace summary {
		font: 11.5px var(--font-mono, ui-monospace);
		cursor: pointer;
		color: var(--hl-fg);
	}
	.answer {
		font-size: 13px;
		color: var(--hl-fg);
	}
</style>
