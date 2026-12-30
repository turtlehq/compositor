<script>
  import BaseItem from './BaseItem.svelte'
  import { menuContext } from './menu.svelte.js'

  let { ref = $bindable(null), ...rest } = $props()
  const menu = menuContext.get()
</script>

<BaseItem bind:ref {menu} {...rest} />
