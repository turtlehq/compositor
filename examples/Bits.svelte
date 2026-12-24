<script>
	import { Checkbox, Command, Dialog, Popover, Slider, Switch, Tabs } from '../src/bits/index.js';

	let dialogOpen = $state(false);
	let popoverOpen = $state(false);
	let popoverAnchor = $state(null);

	let notifications = $state(true);
	let autoSave = $state(false);
	let volume = $state(64);
	let subTab = $state('controls');
	let lastCommand = $state('None');

	const subTabs = [
		{ id: 'controls', label: 'Controls' },
		{ id: 'command', label: 'Command' }
	];

	const commands = [
		{ id: 'new-file', label: 'New File', icon: 'file', shortcut: '⌘N' },
		{ id: 'open-settings', label: 'Open Settings', icon: 'settings', shortcut: '⌘,' },
		{ id: 'search', label: 'Search Workspace', icon: 'search', shortcut: '⌘K' },
		{ id: 'terminal', label: 'Toggle Terminal', icon: 'terminal', shortcut: '⌘`' },
		{ id: 'reload', label: 'Reload Window', icon: 'refresh-cw', shortcut: '⌘R' }
	];

	function bindPopoverTrigger(node) {
		popoverAnchor = node;
		return () => {
			if (popoverAnchor === node) popoverAnchor = null;
		};
	}
</script>

<box class="flex flex-col flex-1 gap-3">
	<box class="flex items-center justify-between">
		<Tabs items={subTabs} bind:value={subTab} />

		<box class="flex items-center gap-2">
			<button
				{@attach bindPopoverTrigger}
				class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 transition-colors duration-150"
				onclick={() => (popoverOpen = !popoverOpen)}
			>
				<icon name="sliders" class="size-3.5 text-zinc-300" />
				<text class="text-zinc-200 text-xs font-medium">Popover</text>
			</button>

			<button
				class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-400 transition-colors duration-150"
				onclick={() => (dialogOpen = true)}
			>
				<icon name="layers" class="size-3.5 text-white" />
				<text class="text-white text-xs font-semibold">Dialog</text>
			</button>
		</box>
	</box>

	{#if subTab === 'controls'}
		<box class="flex flex-col gap-2.5 p-3.5 rounded-xl bg-zinc-900 border border-zinc-800">
			<box class="flex items-center justify-between">
				<box class="flex flex-col gap-0.5">
					<text class="text-zinc-100 text-xs font-medium">Notifications</text>
					<text class="text-zinc-500 text-xs">Switch with data-[state] & keyboard</text>
				</box>
				<Switch bind:checked={notifications} label="Notifications" />
			</box>

			<divider />

			<box class="flex items-center justify-between">
				<box class="flex items-center gap-2.5">
					<Checkbox bind:checked={autoSave} label="Auto-save" />
					<text class="text-zinc-200 text-xs">Auto-save on edit ({autoSave ? 'on' : 'off'})</text>
				</box>
				<text class="text-zinc-500 text-xs font-mono">{autoSave ? 'checked' : 'unchecked'}</text>
			</box>

			<divider />

			<box class="flex items-center justify-between gap-3">
				<text class="text-zinc-200 text-xs font-medium">Volume</text>
				<box class="flex items-center gap-2.5">
					<Slider bind:value={volume} min={0} max={100} label="Volume" />
					<text class="text-zinc-300 text-xs font-mono w-8 text-right">{volume}%</text>
				</box>
			</box>
		</box>
	{:else}
		<box class="flex flex-col gap-2">
			<Command
				items={commands}
				placeholder="Filter commands (↑/↓ + Enter)…"
				onSelect={(item) => (lastCommand = item.label)}
			/>
			<box class="flex items-center justify-between px-1">
				<text class="text-zinc-500 text-xs">Last selected:</text>
				<text class="text-blue-400 text-xs font-mono">{lastCommand}</text>
			</box>
		</box>
	{/if}

	<Popover bind:open={popoverOpen} anchor={popoverAnchor} side="bottom" align="end" class="w-52">
		{#snippet children({ close })}
			<text class="text-white text-xs font-semibold">Floating Popover</text>
			<text class="text-zinc-400 text-xs">Positioned via Floating + DismissableLayer.</text>
			<button
				class="flex items-center justify-center py-1 rounded-md bg-zinc-800 hover:bg-zinc-700"
				onclick={close}
			>
				<text class="text-zinc-200 text-xs">Close</text>
			</button>
		{/snippet}
	</Popover>

	<Dialog
		bind:open={dialogOpen}
		title="Bits Dialog"
		description="Mounted in <portal> with FocusScope (Tab trap + restore) and DismissableLayer (Escape + outside click)."
	>
		{#snippet children({ close })}
			<box class="flex items-center justify-end gap-2">
				<button
					class="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700"
					onclick={close}
				>
					<text class="text-zinc-300 text-xs font-medium">Cancel</text>
				</button>
				<button
					class="px-3 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-400"
					onclick={close}
				>
					<text class="text-white text-xs font-semibold">Confirm</text>
				</button>
			</box>
		{/snippet}
	</Dialog>
</box>
