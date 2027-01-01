<script lang="ts">
	import * as DropdownMenu from '$ui/dropdown-menu/index.js';

	type SplitDirection = 'left' | 'right' | 'up' | 'down';

	let { onSplit }: { onSplit: (direction: SplitDirection) => void } = $props();

	const items: { direction: SplitDirection; label: string; hint: string }[] = [
		{ direction: 'right', label: 'Split Right', hint: '⌥ →' },
		{ direction: 'left', label: 'Split Left', hint: '⌥ ←' },
		{ direction: 'up', label: 'Split Up', hint: '⌥ ↑' },
		{ direction: 'down', label: 'Split Down', hint: '⌥ ↓' }
	];
</script>

<div class="hl-pane-split">
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<button
					{...props}
					type="button"
					class="hl-pane-split__trigger"
					title="Split pane"
					aria-label="Split pane"
				>
					<svg
						viewBox="0 0 24 24"
						width="12"
						height="12"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<rect x="3" y="3" width="18" height="18" rx="2" />
						<path d="M12 3v18" />
					</svg>
				</button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" sideOffset={4} class="w-auto min-w-[10rem]">
			{#each items as item (item.direction)}
				<DropdownMenu.Item class="text-xs" onSelect={() => onSplit(item.direction)}>
					<span>{item.label}</span>
					<DropdownMenu.Shortcut class="text-[0.68rem] tracking-normal">
						{item.hint}
					</DropdownMenu.Shortcut>
				</DropdownMenu.Item>
			{/each}
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</div>

<style>
	.hl-pane-split__trigger[data-state='open'] {
		color: var(--hl-local-accent);
		background: color-mix(in srgb, var(--hl-fg) 8%, transparent);
	}
</style>
