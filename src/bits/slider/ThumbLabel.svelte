<script>
  import Mark from './Mark.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Mark bind:ref {...rest} part="thumb-label" />
