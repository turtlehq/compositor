<script>
	import Counter from './Counter.svelte';
	import FlexPlayground from './examples/FlexPlayground.svelte';
	import Stopwatch from './examples/Stopwatch.svelte';
	import Tasks from './examples/Tasks.svelte';
	import EffectsGrid from './examples/EffectsGrid.svelte';

	const tabs = [
		{ id: 'counter', label: 'Counter' },
		{ id: 'flex', label: 'Flexbox' },
		{ id: 'stopwatch', label: 'Stopwatch' },
		{ id: 'tasks', label: 'Tasks' },
		{ id: 'effects', label: 'Grid & FX' }
	];

	let active = $state('counter');
</script>

<box class="flex flex-col w-full h-full p-5 gap-4">
	<box class="flex items-center justify-between">
		<box class="flex items-center gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800">
			{#each tabs as tab (tab.id)}
				<button
					class={[
						'flex items-center justify-center px-3 py-1.5 rounded-md transition-colors duration-150',
						active === tab.id ? 'bg-zinc-700' : 'bg-transparent hover:bg-zinc-800'
					]}
					onclick={() => (active = tab.id)}
				>
					<text class={['text-xs font-medium', active === tab.id ? 'text-white' : 'text-zinc-400']}>
						{tab.label}
					</text>
				</button>
			{/each}
		</box>

		<text class="text-zinc-500 text-xs">svelte-qml</text>
	</box>

	<divider />

	{#if active === 'counter'}
		<Counter />
	{:else if active === 'flex'}
		<FlexPlayground />
	{:else if active === 'stopwatch'}
		<Stopwatch />
	{:else if active === 'tasks'}
		<Tasks />
	{:else}
		<EffectsGrid />
	{/if}
</box>
