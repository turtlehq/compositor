<script lang="ts" generics="T = never">
	import { Tooltip as TooltipPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";

	let {
		ref = $bindable(null),
		child: childSnippet,
		children,
		...restProps
	}: TooltipPrimitive.TriggerProps<T> & {
		child?: Snippet<[{ props: Record<string, unknown> }]>;
		children?: Snippet;
	} = $props();
</script>

<TooltipPrimitive.Trigger bind:ref data-slot="tooltip-trigger" {...restProps}>
	{#snippet child({ props })}
		{#if childSnippet}
			{@render childSnippet({ props })}
		{:else}
			{@render children?.()}
		{/if}
	{/snippet}
</TooltipPrimitive.Trigger>
