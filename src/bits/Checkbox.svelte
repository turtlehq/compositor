<script>
	let {
		checked = $bindable(false),
		indeterminate = false,
		disabled = false,
		label = 'Checkbox',
		onCheckedChange = undefined,
		class: className = ''
	} = $props();

	let stateStr = $derived(indeterminate ? 'indeterminate' : checked ? 'checked' : 'unchecked');

	function toggle() {
		if (disabled) return;
		checked = !checked;
		onCheckedChange?.(checked);
	}

	function handleKeyDown(ev) {
		if (ev.key === ' ') {
			ev.preventDefault();
			toggle();
		}
	}
</script>

<button
	role="checkbox"
	aria-label={label}
	aria-checked={checked}
	data-state={stateStr}
	data-disabled={disabled ? '' : undefined}
	tabindex={disabled ? -1 : 0}
	{disabled}
	class={[
		'flex items-center justify-center size-4 rounded border transition-colors duration-150',
		'data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-400',
		'data-[state=indeterminate]:bg-blue-500 data-[state=indeterminate]:border-blue-400',
		'data-[state=unchecked]:bg-zinc-950 data-[state=unchecked]:border-zinc-600',
		'disabled:opacity-40',
		className
	]}
	onclick={toggle}
	onkeydown={handleKeyDown}
>
	{#if indeterminate}
		<text class="text-white text-xs font-bold">–</text>
	{:else if checked}
		<icon name="check" class="size-3 text-zinc-950" />
	{/if}
</button>
