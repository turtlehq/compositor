<script>
	let count = $state(0);
	let bars = $derived(Array.from({ length: count % 5 }, (_, i) => i));
</script>

<column class="x-6 y-6 gap-3">
	<text class="text-[#e6e6e6] text-[28px] font-medium">Count: {count}</text>
	<rectangle
		class={[
			'w-40 h-11 rounded-lg',
			count % 2 ? 'bg-blue-500 hover:bg-blue-400' : 'bg-green-500 hover:bg-green-400',
			count >= 3 && 'border-2 border-amber-400'
		]}
	>
		<text class="center-in-parent text-white text-base font-semibold">Increment</text>
		<mouse-area objectName="increment" class="inset-0" onclick={() => count++} />
	</rectangle>
	{#each bars as i (i)}
		<rectangle width={40 + i * 30} class="h-[10px] rounded-[5px] bg-violet-400" />
	{/each}
	{#if count >= 3}
		<text class="text-amber-400 text-sm">three or more</text>
	{/if}
</column>
