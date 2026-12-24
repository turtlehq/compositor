<script>
	const directions = ['flex-row', 'flex-col'];
	const justifies = ['justify-start', 'justify-center', 'justify-between', 'justify-evenly'];
	const aligns = ['items-start', 'items-center', 'items-end', 'items-stretch'];
	const gaps = ['gap-1', 'gap-3', 'gap-6'];

	let dir = $state('flex-row');
	let justify = $state('justify-between');
	let align = $state('items-center');
	let gap = $state('gap-3');

	const boxes = [
		{ id: 1, label: 'A', cls: 'w-12 h-10 bg-blue-500' },
		{ id: 2, label: 'B', cls: 'w-16 h-14 bg-violet-500' },
		{ id: 3, label: 'C', cls: 'w-12 h-8 bg-emerald-500' },
		{ id: 4, label: 'D', cls: 'w-14 h-12 bg-amber-500' }
	];
</script>

<view class="flex flex-col flex-1 gap-3">
	<view class="flex flex-wrap gap-1.5">
		{#each directions as opt (opt)}
			<rectangle
				class={[
					'flex items-center justify-center px-2.5 py-1 rounded-md border',
					dir === opt
						? 'bg-blue-500/20 border-blue-400'
						: 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
				]}
			>
				<text class={['text-xs font-medium', dir === opt ? 'text-blue-300' : 'text-zinc-400']}>{opt}</text>
				<mouse-area class="inset-0" onclick={() => (dir = opt)} />
			</rectangle>
		{/each}

		{#each gaps as opt (opt)}
			<rectangle
				class={[
					'flex items-center justify-center px-2.5 py-1 rounded-md border',
					gap === opt
						? 'bg-emerald-500/20 border-emerald-400'
						: 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
				]}
			>
				<text class={['text-xs font-medium', gap === opt ? 'text-emerald-300' : 'text-zinc-400']}>{opt}</text>
				<mouse-area class="inset-0" onclick={() => (gap = opt)} />
			</rectangle>
		{/each}
	</view>

	<view class="flex flex-wrap gap-1.5">
		{#each justifies as opt (opt)}
			<rectangle
				class={[
					'flex items-center justify-center px-2.5 py-1 rounded-md border',
					justify === opt
						? 'bg-violet-500/20 border-violet-400'
						: 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
				]}
			>
				<text class={['text-xs font-medium', justify === opt ? 'text-violet-300' : 'text-zinc-400']}>{opt}</text>
				<mouse-area class="inset-0" onclick={() => (justify = opt)} />
			</rectangle>
		{/each}
	</view>

	<view class="flex flex-wrap gap-1.5">
		{#each aligns as opt (opt)}
			<rectangle
				class={[
					'flex items-center justify-center px-2.5 py-1 rounded-md border',
					align === opt
						? 'bg-amber-500/20 border-amber-400'
						: 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
				]}
			>
				<text class={['text-xs font-medium', align === opt ? 'text-amber-300' : 'text-zinc-400']}>{opt}</text>
				<mouse-area class="inset-0" onclick={() => (align = opt)} />
			</rectangle>
		{/each}
	</view>

	<rectangle class={['flex flex-1 p-4 rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden', dir, justify, align, gap]}>
		{#each boxes as box (box.id)}
			<rectangle class={['flex items-center justify-center rounded-lg', align === 'items-stretch' ? 'min-w-10 min-h-8 ' + box.cls.replace(/[wh]-\d+/g, '') : box.cls]}>
				<text class="text-white text-sm font-bold">{box.label}</text>
			</rectangle>
		{/each}
	</rectangle>
</view>
