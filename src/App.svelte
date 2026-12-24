<script>
	import Counter from './Counter.svelte';
	import Stopwatch from './examples/Stopwatch.svelte';
	import FlexPlayground from './examples/FlexPlayground.svelte';
	import Tasks from './examples/Tasks.svelte';

	const tabs = [
		{ id: 'counter', label: 'Counter' },
		{ id: 'flex', label: 'Flexbox' },
		{ id: 'stopwatch', label: 'Stopwatch' },
		{ id: 'tasks', label: 'Tasks' }
	];

	let active = $state('counter');
</script>

<view class="flex flex-col w-full h-full p-5 gap-4">
	<view class="flex items-center justify-between">
		<rectangle class="flex items-center gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800">
			{#each tabs as tab (tab.id)}
				<rectangle
					class={[
						'flex items-center justify-center px-3 py-1.5 rounded-md',
						active === tab.id ? 'bg-zinc-700' : 'bg-transparent hover:bg-zinc-800'
					]}
				>
					<text class={['text-xs font-medium', active === tab.id ? 'text-white' : 'text-zinc-400']}>
						{tab.label}
					</text>
					<mouse-area class="inset-0" onclick={() => (active = tab.id)} />
				</rectangle>
			{/each}
		</rectangle>

		<text class="text-zinc-500 text-xs">svelte-qml</text>
	</view>

	{#if active === 'counter'}
		<Counter />
	{:else if active === 'flex'}
		<FlexPlayground />
	{:else if active === 'stopwatch'}
		<Stopwatch />
	{:else}
		<Tasks />
	{/if}
</view>
