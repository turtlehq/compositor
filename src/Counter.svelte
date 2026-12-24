<script>
	let count = $state(0);
	let bars = $derived(Array.from({ length: count % 5 }, (_, i) => i));
</script>

<view class="flex flex-col w-full h-full p-6 gap-4">
	<view class="flex items-center justify-between">
		<text class="text-[#e6e6e6] text-[28px] font-medium">Count: {count}</text>
		<rectangle class="flex items-center justify-center px-3 py-1 rounded-full bg-zinc-800 border border-zinc-700">
			<text class="text-zinc-300 text-xs font-medium">{count % 2 ? 'odd' : 'even'}</text>
		</rectangle>
	</view>

	<view class="flex items-center gap-3">
		<rectangle
			class={[
				'flex items-center justify-center w-40 h-11 rounded-lg',
				count % 2 ? 'bg-blue-500 hover:bg-blue-400' : 'bg-green-500 hover:bg-green-400',
				count >= 3 && 'border-2 border-amber-400'
			]}
		>
			<text class="text-white text-base font-semibold">Increment</text>
			<mouse-area objectName="increment" class="inset-0" onclick={() => count++} />
		</rectangle>

		<rectangle class="flex flex-1 items-center justify-center h-11 rounded-lg bg-zinc-800 border border-zinc-700">
			<text class="text-zinc-400 text-sm">{bars.length} / 4 bars</text>
		</rectangle>
	</view>

	<view class="flex flex-wrap gap-2">
		{#each bars as i (i)}
			<rectangle width={40 + i * 30} class="h-3 rounded-full bg-violet-400" />
		{/each}
	</view>

	{#if count >= 3}
		<text class="text-amber-400 text-sm">three or more</text>
	{/if}
</view>
