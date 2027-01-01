<script>
  import ListRoot from '../listbox/Root.svelte'

  let { value = $bindable(), open = $bindable(false), inputValue = $bindable(''), allowDeselect = true, ...rest } = $props()
</script>

<ListRoot name="combobox" typing bind:value bind:open bind:inputValue {allowDeselect} {...rest} />
