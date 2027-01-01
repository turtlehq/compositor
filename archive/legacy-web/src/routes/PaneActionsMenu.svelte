<script lang="ts">
	import * as DropdownMenu from '$ui/dropdown-menu/index.js';
	import Icon from '$lib/icons/Icon.svelte';
	import PaneFullscreenIcon from '$lib/icons/PaneFullscreenIcon.svelte';
	import ZedExpandIcon from '$lib/icons/ZedExpandIcon.svelte';

	type SplitDirection = 'left' | 'right' | 'up' | 'down';

	let {
		onSplit,
		paneMaximized = false,
		tabMaximized = false,
		onTogglePaneMaximize,
		onToggleTabMaximize,
		hostMaximized = false,
		onToggleHostMaximize,
		onPin,
		isGroup = false,
		onUngroup
	}: {
		onSplit: (direction: SplitDirection) => void;
		paneMaximized?: boolean;
		tabMaximized?: boolean;
		onTogglePaneMaximize: () => void;
		onToggleTabMaximize: () => void;
		hostMaximized?: boolean;
		onToggleHostMaximize?: () => void;
		onPin?: () => void;
		isGroup?: boolean;
		onUngroup?: () => void;
	} = $props();

	const splitItems: { direction: SplitDirection; label: string; hint: string }[] = [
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
					title="Pane actions"
					aria-label="Pane actions"
				>
					<Icon name="ellipsis" size={12} strokeWidth={2} />
				</button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" sideOffset={4} class="w-auto min-w-[11.5rem]">
			{#each splitItems as item (item.direction)}
				<DropdownMenu.Item class="text-xs" onSelect={() => onSplit(item.direction)}>
					<span>{item.label}</span>
					<DropdownMenu.Shortcut class="text-[0.68rem] tracking-normal">
						{item.hint}
					</DropdownMenu.Shortcut>
				</DropdownMenu.Item>
			{/each}
			<DropdownMenu.Separator />
			<DropdownMenu.Item class="text-xs" onSelect={() => onTogglePaneMaximize()}>
				<span class="hl-pane-actions__icon" aria-hidden="true">
					<PaneFullscreenIcon expanded={paneMaximized} />
				</span>
				<span>{paneMaximized ? 'Exit pane fullscreen' : 'Pane fullscreen'}</span>
				{#if paneMaximized}
					<DropdownMenu.Shortcut class="text-[0.68rem] tracking-normal">Esc</DropdownMenu.Shortcut>
				{/if}
			</DropdownMenu.Item>
			<DropdownMenu.Item class="text-xs" onSelect={() => onToggleTabMaximize()}>
				<span class="hl-pane-actions__icon" aria-hidden="true">
					<ZedExpandIcon expanded={tabMaximized} />
				</span>
				<span>{tabMaximized ? 'Exit tab fullscreen' : 'Tab fullscreen'}</span>
				{#if tabMaximized}
					<DropdownMenu.Shortcut class="text-[0.68rem] tracking-normal">Esc</DropdownMenu.Shortcut>
				{/if}
			</DropdownMenu.Item>
			{#if onPin || (isGroup && onUngroup)}
				<DropdownMenu.Separator />
				{#if onPin}
					<DropdownMenu.Item class="text-xs" onSelect={() => onPin()}>
						<span class="hl-pane-actions__icon" aria-hidden="true">
							<Icon name="pin" size={12} strokeWidth={2} />
						</span>
						<span>Pin tab</span>
						<DropdownMenu.Shortcut class="text-[0.68rem] tracking-normal">⌥ P</DropdownMenu.Shortcut>
					</DropdownMenu.Item>
				{/if}
				{#if isGroup && onUngroup}
					<DropdownMenu.Item class="text-xs" onSelect={() => onUngroup()}>
						<span class="hl-pane-actions__icon" aria-hidden="true">
							<Icon name="ungroup" size={12} strokeWidth={2} />
						</span>
						<span>Ungroup tabs</span>
					</DropdownMenu.Item>
				{/if}
			{/if}
			{#if onToggleHostMaximize}
				<DropdownMenu.Item class="text-xs" onSelect={() => onToggleHostMaximize()}>
					<span class="hl-pane-actions__icon" aria-hidden="true">
						<Icon name={hostMaximized ? 'minimize-2' : 'maximize-2'} size={12} strokeWidth={2} />
					</span>
					<span>{hostMaximized ? 'Restore window size' : 'Maximize window'}</span>
				</DropdownMenu.Item>
			{/if}
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</div>

<style>
	.hl-pane-split__trigger[data-state='open'] {
		color: var(--hl-local-accent);
		background: color-mix(in srgb, var(--hl-fg) 8%, transparent);
	}

	.hl-pane-actions__icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 12px;
		height: 12px;
		flex-shrink: 0;
		opacity: 0.8;
	}

	.hl-pane-actions__icon :global(svg) {
		width: 12px;
		height: 12px;
		display: block;
	}
</style>

