<script>
  // Always over the page: inside the menu it came from, that one would cut it off.
  import Portal from '../popup/Portal.svelte'
  import Content from './Content.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Portal>
  <Content bind:ref side="right" align="center" loop {...rest} />
</Portal>
