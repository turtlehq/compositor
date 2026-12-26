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
		'data-[state=checked]:bg-primary data-[state=checked]:border-primary',
		'data-[state=indeterminate]:bg-primary data-[state=indeterminate]:border-primary',
		'data-[state=unchecked]:bg-background data-[state=unchecked]:border-input',
		'disabled:opacity-40',
		className
	]}
	onclick={toggle}
	onkeydown={handleKeyDown}
>
	{#if indeterminate}
		<text class="text-primary-foreground text-xs font-bold">–</text>
	{:else if checked}
		<icon name="check" class="size-3 text-primary-foreground" />
	{/if}
</button>
