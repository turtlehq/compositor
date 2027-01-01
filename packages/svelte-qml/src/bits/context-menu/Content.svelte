<script>
  import Content from '../menu/Content.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Content bind:ref side="right" align="start" {...rest} />
