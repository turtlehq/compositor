<script>
  import MenuTrigger from '../menu/Trigger.svelte'
  import { menuContext } from '../menu/menu.svelte.js'

  let { ref = $bindable(null), ...rest } = $props()
  const menu = menuContext.get()
</script>

<MenuTrigger bind:ref {menu} toggle={(byKey) => (menu.popup.open ? menu.popup.close() : menu.open(byKey))} {...rest} />
