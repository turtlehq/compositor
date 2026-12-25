<script>
	import { registerDismissableLayer } from './behaviors/dismissable.svelte.js';
	import { createFocusScope } from './behaviors/focus-scope.svelte.js';

	let {
		open = $bindable(false),
		title = '',
		description = '',
		onOpenChange = undefined,
		children = undefined,
		class: className = ''
	} = $props();

	let contentEl = null;

	function setOpen(next) {
		if (open === next) return;
		open = next;
		onOpenChange?.(next);
	}

	function attachLayer(node) {
		contentEl = node;
		const unsubDismiss = registerDismissableLayer({
			getContent: () => contentEl,
			onDismiss: () => setOpen(false)
		});
		const unsubFocus = createFocusScope({
			getContainer: () => contentEl
		});
		return () => {
			unsubDismiss();
			unsubFocus();
			if (contentEl === node) contentEl = null;
		};
	}
</script>

{#if open}
	<portal>
		<box
			class="flex w-full h-full items-center justify-center bg-black/60 cursor-default"
			onclick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
		>
			<box
				{@attach attachLayer}
				role="dialog"
				aria-label={title || 'Dialog'}
				aria-description={description}
				data-state="open"
				tabindex={-1}
				class={[
					'flex flex-col w-80 p-4 rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl gap-3',
					className
				]}
			>
				{#if title}
					<box class="flex items-center justify-between">
						<text class="text-white text-sm font-semibold">{title}</text>
						<button
							role="button"
							aria-label="Close dialog"
							class="flex items-center justify-center size-6 rounded-md bg-zinc-800 hover:bg-zinc-700"
							onclick={() => setOpen(false)}
						>
							<icon name="x" class="size-3.5 text-zinc-300" />
						</button>
					</box>
				{/if}
				{#if description}
					<text class="text-zinc-400 text-xs leading-relaxed">{description}</text>
				{/if}
				{#if children}
					{@render children({ close: () => setOpen(false) })}
				{/if}
			</box>
		</box>
	</portal>
{/if}
