<script>
	let nextId = 5;
	let filter = $state('all');
	let items = $state([
		{ id: 1, title: 'Svelte 5 custom renderer for QML', done: true },
		{ id: 2, title: 'Tailwind utility mapper (tw.js)', done: true },
		{ id: 3, title: 'Pure-JS CSS Flexbox layout engine', done: true },
		{ id: 4, title: 'Add transitions & MultiEffect shadows', done: false }
	]);

	const extras = [
		'Wire QtQuick.Effects blur',
		'Add CSS Grid solver',
		'Support active: & focus: variants',
		'Preserve state across hot reloads'
	];

	let doneCount = $derived(items.filter((i) => i.done).length);
	let visible = $derived(
		filter === 'active'
			? items.filter((i) => !i.done)
			: filter === 'done'
				? items.filter((i) => i.done)
				: items
	);

	function toggle(id) {
		items = items.map((i) => (i.id === id ? { ...i, done: !i.done } : i));
	}

	function addSample() {
		const title = extras[(nextId - 5) % extras.length];
		items = [...items, { id: nextId++, title, done: false }];
	}

	function clearDone() {
		items = items.filter((i) => !i.done);
	}
</script>

<view class="flex flex-col flex-1 gap-3">
	<view class="flex items-center justify-between">
		<view class="flex items-center gap-1.5">
			{#each ['all', 'active', 'done'] as f (f)}
				<rectangle
					class={[
						'flex items-center justify-center px-3 py-1 rounded-full border',
						filter === f
							? 'bg-blue-500 border-blue-400'
							: 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
					]}
				>
					<text class={['text-xs font-medium', filter === f ? 'text-white' : 'text-zinc-400']}>{f}</text>
					<mouse-area class="inset-0" onclick={() => (filter = f)} />
				</rectangle>
			{/each}
		</view>

		<text class="text-zinc-400 text-xs font-medium">{doneCount} / {items.length} done</text>
	</view>

	<view class="flex flex-col flex-1 gap-1.5 overflow-hidden">
		{#each visible as item (item.id)}
			<rectangle class="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800">
				<rectangle
					class={[
						'flex items-center justify-center size-4 rounded border',
						item.done ? 'bg-emerald-500 border-emerald-400' : 'bg-zinc-950 border-zinc-600'
					]}
				>
					{#if item.done}
						<text class="text-zinc-950 text-xs font-bold">✓</text>
					{/if}
				</rectangle>
				<text class={['text-sm', item.done ? 'text-zinc-500 line-through' : 'text-zinc-200']}>
					{item.title}
				</text>
				<mouse-area class="inset-0" onclick={() => toggle(item.id)} />
			</rectangle>
		{/each}
	</view>

	<view class="flex items-center gap-2">
		<rectangle class="flex flex-1 items-center justify-center h-9 rounded-lg bg-blue-500 hover:bg-blue-400">
			<text class="text-white text-xs font-semibold">+ Add task</text>
			<mouse-area class="inset-0" onclick={addSample} />
		</rectangle>
		<rectangle class="flex items-center justify-center px-4 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700">
			<text class="text-zinc-300 text-xs font-medium">Clear done</text>
			<mouse-area class="inset-0" onclick={clearDone} />
		</rectangle>
	</view>
</view>
