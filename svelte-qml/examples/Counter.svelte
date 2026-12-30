<script>
	let count = $state(0);
	let bars = $derived(Array.from({ length: count % 5 }, (_, i) => i));
</script>

<box class="flex flex-col flex-1 gap-4">
	<box class="flex items-center justify-between">
		<text class="text-[#e6e6e6] text-[28px] font-medium">Count: {count}</text>
		<box class="flex items-center justify-center px-3 py-1 rounded-full bg-zinc-800 border border-zinc-700">
			<text class="text-zinc-300 text-xs font-medium">{count % 2 ? 'odd' : 'even'}</text>
		</box>
	</box>

	<box class="flex items-center gap-3">
		<button
			objectName="increment"
			class={[
				'flex items-center justify-center w-40 h-11 rounded-lg transition-all duration-150 motion-safe:active:scale-[0.97]',
				count % 2 ? 'bg-blue-500 hover:bg-blue-400' : 'bg-green-500 hover:bg-green-400',
				count >= 3 && 'border-2 border-amber-400'
			]}
			onclick={() => count++}
		>
			<text class="text-white text-base font-semibold">Increment</text>
		</button>

		<box class="flex flex-1 items-center justify-center h-11 rounded-lg bg-zinc-800 border border-zinc-700">
			<text class="text-zinc-400 text-sm">{bars.length} / 4 bars</text>
		</box>
	</box>

	<box class="flex flex-wrap gap-2">
		{#each bars as i (i)}
			<box width={40 + i * 30} class="h-3 rounded-full bg-violet-400" />
		{/each}
	</box>

	{#if count >= 3}
		<text class="text-amber-400 text-sm">three or more</text>
	{/if}
</box>
