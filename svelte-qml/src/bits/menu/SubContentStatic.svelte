<script>
  import Content from './Content.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Content bind:ref loop {...rest} inPlace />
