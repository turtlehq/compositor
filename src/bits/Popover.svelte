<script>
	import { registerDismissableLayer } from './behaviors/dismissable.svelte.js';
	import { resolveFloating } from './behaviors/floating.svelte.js';

	let {
		open = $bindable(false),
		anchor = null,
		side = 'bottom',
		align = 'start',
		sideOffset = 6,
		onOpenChange = undefined,
		children = undefined,
		class: className = ''
	} = $props();

	let contentEl = null;
	let pos = $state({ x: 16, y: 16, side: 'bottom', align: 'start' });

	function setOpen(next) {
		if (open === next) return;
		open = next;
		onOpenChange?.(next);
	}

	function attachPopover(node) {
		contentEl = node;
		const reposition = () => {
			if (!anchor || !contentEl) return;
			pos = resolveFloating(anchor, contentEl, { side, align, sideOffset });
		};
		queueMicrotask(reposition);
		const timer = setTimeout(reposition, 16);

		const unsubDismiss = registerDismissableLayer({
			getContent: () => contentEl,
			getTrigger: () => anchor,
			onDismiss: () => setOpen(false)
		});

		return () => {
			clearTimeout(timer);
			unsubDismiss();
			if (contentEl === node) contentEl = null;
		};
	}
</script>

{#if open}
	<portal>
		<box
			{@attach attachPopover}
			role="dialog"
			data-state="open"
			data-side={pos.side}
			data-align={pos.align}
			x={pos.x}
			y={pos.y}
			class={[
				'absolute flex flex-col p-3 rounded-xl bg-zinc-900 border border-zinc-700 shadow-xl gap-2',
				className
			]}
		>
			{#if children}
				{@render children({ close: () => setOpen(false) })}
			{/if}
		</box>
	</portal>
{/if}
