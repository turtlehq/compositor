<script>
  import ListRoot from '../listbox/Root.svelte'

  let { value = $bindable(), open = $bindable(false), ...rest } = $props()
</script>

<ListRoot name="select" bind:value bind:open {...rest} />
