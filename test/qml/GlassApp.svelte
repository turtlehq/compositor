<script>
	import { Dialog, Popover, Tooltip } from '../../src/bits/index.js';
	import { DropdownMenu } from '../../src/ui/index.js';
	let log = $state('');
	let on = $state(true);
	let shown = $state(true);
	let open = $state(false);
	let dialog = $state(false);
	let menu = $state(false);
	let left = $state(40);
	let typed = $state('');
	const say = (what) => (log += what + ' ');
</script>

<box class="relative w-full h-full bg-background" onkeydown={(e) => say(`key:${e.key}`)}>
	<text objectName="log" class="absolute left-2 top-2 text-foreground text-xs">{log}</text>
	<text objectName="typed" class="absolute left-2 top-6 text-foreground text-xs">{typed}</text>
	<button objectName="behind" class="absolute left-0 top-10 w-full h-60 bg-blue-500" onclick={() => say('behind')}></button>
	<input objectName="pageField" class="absolute left-4 bottom-4 w-40 h-8 bg-muted" value="" oninput={(e) => (typed = e.target.value)} />
	<button objectName="toggle" class="absolute right-2 bottom-2 w-10 h-8" onclick={() => (on = !on)}></button>
	<button objectName="hide" class="absolute right-14 bottom-2 w-10 h-8" onclick={() => (shown = !shown)}></button>
	<button objectName="move" class="absolute right-28 bottom-2 w-10 h-8" onclick={() => (left += 60)}></button>
	<button objectName="ask" class="absolute right-42 bottom-2 w-10 h-8" onclick={() => (dialog = true)}></button>
	<Dialog.Root bind:open={dialog}>
		<Dialog.Portal>
			<Dialog.Overlay>
				<Dialog.Content>
					<input objectName="dialogField" class="w-24 h-8 bg-muted" value="" oninput={(e) => (typed = e.target.value)} />
					<button objectName="confirm" class="w-14 h-8" onclick={() => say('confirm')}></button>
					<DropdownMenu.Root bind:open={menu}>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}<button {...props} objectName="menuTrigger" class="w-14 h-8"></button>{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content>
							{#each ['Copy', 'Paste'] as label (label)}<DropdownMenu.Item onSelect={() => say(label)}><text>{label}</text></DropdownMenu.Item>{/each}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				</Dialog.Content>
			</Dialog.Overlay>
		</Dialog.Portal>
	</Dialog.Root>
	<box objectName="through" class="absolute left-4 top-32 w-20 h-10 above-glass bg-red-500 pointer-events-none"></box>
	{#if shown}
		<box x={left} y={60} objectName="bar" class={['absolute flex items-center w-80 h-12 px-3 gap-3 rounded-full', on && 'glass']} onpointerdown={() => say('bar')} onclick={() => say('barclick')}>
			<button objectName="first" class="w-14 h-8 hover:bg-red-500" onclick={() => say('first')}></button>
			<input objectName="glassField" class="w-24 h-8 bg-muted" value="" oninput={(e) => (typed = e.target.value)} />
			<Popover.Root bind:open>
				<Popover.Trigger>
					{#snippet child({ props, attachTrigger })}<button {...props} {@attach attachTrigger} objectName="trigger" class="w-14 h-8"></button>{/snippet}
				</Popover.Trigger>
				<Popover.Portal><Popover.Content class="w-40"><text objectName="panel" class="text-foreground text-sm">Panel</text></Popover.Content></Popover.Portal>
			</Popover.Root>
		</box>
	{/if}
</box>
