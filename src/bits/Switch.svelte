<script>
	let {
		checked = $bindable(false),
		disabled = false,
		label = 'Toggle',
		onCheckedChange = undefined,
		class: className = ''
	} = $props();

	function toggle() {
		if (disabled) return;
		checked = !checked;
		onCheckedChange?.(checked);
	}

	function handleKeyDown(ev) {
		if (ev.key === ' ' || ev.key === 'Enter') {
			ev.preventDefault();
			toggle();
		}
	}
</script>

<button
	role="switch"
	aria-label={label}
	aria-checked={checked}
	data-state={checked ? 'checked' : 'unchecked'}
	data-disabled={disabled ? '' : undefined}
	tabindex={disabled ? -1 : 0}
	{disabled}
	class={[
		'flex items-center w-10 h-5 px-0.5 rounded-full border transition-colors duration-150',
		'data-[state=checked]:bg-blue-500 data-[state=checked]:border-blue-400',
		'data-[state=unchecked]:bg-zinc-800 data-[state=unchecked]:border-zinc-700',
		'disabled:opacity-40',
		className
	]}
	onclick={toggle}
	onkeydown={handleKeyDown}
>
	<box
		data-state={checked ? 'checked' : 'unchecked'}
		class="size-4 rounded-full bg-white transition-transform duration-150 data-[state=checked]:translate-x-5"
	/>
</button>
