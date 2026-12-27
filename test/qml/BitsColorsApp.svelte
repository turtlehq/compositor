<script>
	// Every built-in component with its panel open, for looking at colors.
	import {
		Calendar, DatePicker, Splitter, Toast
	} from '../../src/bits/index.js';
	import { Checkbox, Command, Dialog, DropdownMenu, Popover, Slider, Switch, Tabs } from '../../src/ui/index.js';
	import { SURFACE_BODY } from '../../src/bits/surface-layout.js';
	import ToastRoot from '../../src/bits/toast/Root.svelte';

	const tabs = [{ id: 'a', label: 'Active' }, { id: 'b', label: 'Other' }, { id: 'c', label: 'Disabled', disabled: true }];
	const commands = [
		{ id: 'n', label: 'Selected', icon: 'file', shortcut: '⌘N' },
		{ id: 's', label: 'Settings', icon: 'settings', shortcut: '⌘,' }
	];
	const month = { year: 2026, month: 12, day: 1 };
	const day = { year: 2026, month: 12, day: 26 };
	let menuOpen = $state(false);
	let popoverOpen = $state(false);
	let dateOpen = $state(false);
	let dialogOpen = $state(false);
	$effect(() => {
		menuOpen = popoverOpen = dateOpen = true;
	});
</script>

<Toast.Provider duration={0}>
	<box class="relative flex flex-col w-full h-full bg-background p-4 gap-3">
		<box class="flex items-center gap-3">
			<Tabs.Root value="a"><Tabs.List>{#each tabs as tab (tab.id)}<Tabs.Trigger value={tab.id} disabled={tab.disabled}><text>{tab.label}</text></Tabs.Trigger>{/each}</Tabs.List></Tabs.Root>
			<Switch checked={true} />
			<Switch checked={false} />
			<Checkbox checked={true} />
			<Checkbox checked={false} />
			<Checkbox indeterminate={true} />
			<Slider value={60} class="w-40" />
			<button objectName="dialog" class="px-2.5 py-1.5 rounded-lg bg-primary" onclick={() => (dialogOpen = true)}>
				<text class="text-primary-foreground text-xs">Dialog</text>
			</button>
		</box>
		<box class="flex gap-3">
			<box class="w-72">
				<Command.Root class="h-auto rounded-xl border border-border">
					<Command.Input placeholder="Type a command…" />
					<Command.List>
						<Command.Group>
							{#each commands as item (item.id)}
								<Command.Item value={item.label}><icon name={item.icon} class="size-3.5" /><text>{item.label}</text><Command.Shortcut><text>{item.shortcut}</text></Command.Shortcut></Command.Item>
							{/each}
						</Command.Group>
					</Command.List>
				</Command.Root>
			</box>
			<box class="w-64">
				<Calendar.Root value={day} placeholder={month}><Calendar.Header /><Calendar.Grid class="w-full" /></Calendar.Root>
			</box>
			<box class="flex flex-col gap-2 w-64">
				<ToastRoot toast={{ id: '1', open: true, title: 'Saved', description: 'A normal toast' }} />
				<ToastRoot toast={{ id: '2', open: true, title: 'Failed', description: 'A destructive toast', variant: 'destructive' }} />
				<Toast.Action altText="Undo" />
				<box class="h-20"><Splitter>
					{#snippet first()}<text class="text-foreground text-xs">Left</text>{/snippet}
					{#snippet second()}<text class="text-foreground text-xs">Right</text>{/snippet}
				</Splitter></box>
			</box>
		</box>
		<box class="flex gap-40">
			<DropdownMenu.Root bind:open={menuOpen}>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}<button {...props} class="flex"><text class="text-foreground text-xs">Menu</text></button>{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content>
					<DropdownMenu.Label><text>Actions</text></DropdownMenu.Label>
					<DropdownMenu.Item><icon name="copy" class="size-3.5" /><text>Duplicate</text><DropdownMenu.Shortcut><text>⌘D</text></DropdownMenu.Shortcut></DropdownMenu.Item>
					<DropdownMenu.Item disabled><text>Disabled</text></DropdownMenu.Item>
					<DropdownMenu.CheckboxItem checked><text>Checked</text></DropdownMenu.CheckboxItem>
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive"><icon name="trash" class="size-3.5" /><text>Delete</text></DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
			<Popover.Root bind:open={popoverOpen}>
				<Popover.Trigger>
					{#snippet child({ props })}<button {...props} class="flex"><text class="text-foreground text-xs">Popover</text></button>{/snippet}
				</Popover.Trigger>
				<Popover.Content align="start" class="w-40"><text class={SURFACE_BODY}>Popover text</text></Popover.Content>
			</Popover.Root>
			<DatePicker.Root bind:open={dateOpen} value={day} placeholder={month}>
				<DatePicker.Trigger>
					{#snippet child({ props, attachTrigger })}<button {...props} {@attach attachTrigger} class="flex"><text class="text-foreground text-xs">Date</text></button>{/snippet}
				</DatePicker.Trigger>
				<DatePicker.Portal><DatePicker.Content /></DatePicker.Portal>
			</DatePicker.Root>
		</box>
		<Dialog.Root bind:open={dialogOpen}>
					<Dialog.Content>
						<Dialog.Title><text>Dialog</text></Dialog.Title>
						<Dialog.Description><text>Dialog text</text></Dialog.Description>
					</Dialog.Content>
		</Dialog.Root>
	</box>
</Toast.Provider>
