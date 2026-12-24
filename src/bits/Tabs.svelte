<script>
	import { RovingFocus } from './behaviors/roving-focus.svelte.js';

	let {
		items = [],
		value = $bindable(''),
		orientation = 'horizontal',
		onValueChange = undefined,
		class: className = ''
	} = $props();

	const roving = new RovingFocus({
		onActivate: (id) => {
			value = id;
			onValueChange?.(id);
		}
	});

	$effect(() => {
		roving.orientation = orientation;
		if (value) roving.activeId = value;
	});

	function attachTrigger(item) {
		return (node) =>
			roving.register(item.id, () => node, {
				disabled: () => Boolean(item.disabled),
				label: () => item.label
			});
	}
</script>

<box
	role="tablist"
	data-orientation={orientation}
	class={['flex items-center gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800', className]}
>
	{#each items as item (item.id)}
		<button
			{@attach attachTrigger(item)}
			role="tab"
			aria-selected={value === item.id}
			data-state={value === item.id ? 'active' : 'inactive'}
			data-orientation={orientation}
			data-disabled={item.disabled ? '' : undefined}
			tabindex={value === item.id ? 0 : -1}
			disabled={Boolean(item.disabled)}
			class={[
				'flex items-center justify-center px-2.5 py-1 rounded-md transition-colors duration-150',
				'data-[state=active]:bg-zinc-700 data-[state=inactive]:bg-transparent hover:bg-zinc-800',
				'disabled:opacity-40'
			]}
			onclick={() => {
				if (item.disabled) return;
				value = item.id;
				roving.activeId = item.id;
				onValueChange?.(item.id);
			}}
			onkeydown={(ev) => roving.handleKeyDown(ev)}
		>
			<text class={['text-xs font-medium', value === item.id ? 'text-white' : 'text-zinc-400']}>
				{item.label}
			</text>
		</button>
	{/each}
</box>
