<script>
  // What is chosen, or the placeholder.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { listboxContext } from '../listbox/listbox.svelte.js'

  let { ref = $bindable(null), placeholder = undefined, child = undefined, children: inner = undefined, ...rest } = $props()

  const list = listboxContext.get()
  let chosen = $derived(list.values.map((value) => ({ value, label: list.labelOf(value) })))
  let told = $derived({
    selection: {
      type: list.multiple ? 'multiple' : 'single',
      selected: list.multiple ? chosen : chosen[0],
      setValue: list.setValue,
    },
    placeholder: placeholder ?? null,
    disabled: list.props.disabled,
  })
  let own = $derived({ 'data-placeholder': flag(chosen.length === 0), 'data-select-value': '', ...rest })
</script>

<Part bind:ref props={own} {told} {child}>
  {#if inner}
    {@render inner(told)}
  {:else}
    <text>{chosen.map((item) => item.label).join(', ') || (placeholder ?? '')}</text>
  {/if}
</Part>
