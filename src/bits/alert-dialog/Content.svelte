<script>
  import Content from '../dialog/Content.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Content bind:ref interactOutsideBehavior="ignore" focusSelf {...rest} />
