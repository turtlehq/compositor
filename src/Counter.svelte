<script>
	let count = $state(0);
	let bars = $derived(Array.from({ length: count % 5 }, (_, i) => i));
</script>

<column x={24} y={24} spacing={12}>
	<text color="#e6e6e6" font.pixelSize={28}>Count: {count}</text>
	<rectangle width={160} height={44} radius={8} color={count % 2 ? '#3b82f6' : '#22c55e'}>
		<text anchors.centerIn="parent" color="white" font.pixelSize={16}>Increment</text>
		<mouse-area objectName="increment" anchors.fill="parent" onclick={() => count++} />
	</rectangle>
	{#each bars as i (i)}
		<rectangle width={40 + i * 30} height={10} radius={5} color="#a78bfa" />
	{/each}
	{#if count >= 3}
		<text color="#fbbf24" font.pixelSize={14}>three or more</text>
	{/if}
</column>
