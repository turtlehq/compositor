<script>
  import BaseItem from './BaseItem.svelte'
  import { menuContext, radioGroupContext } from './menu.svelte.js'

  let { ref = $bindable(null), value, ...rest } = $props()

  const menu = menuContext.get()
  const group = radioGroupContext.get()
  let checked = $derived(group.value === value)
</script>

<BaseItem
  bind:ref
  {menu}
  kind="radio-item"
  own={{ role: 'menuitemradio', 'aria-checked': checked, 'data-state': checked ? 'checked' : 'unchecked', 'data-value': value }}
  told={{ checked }}
  choose={() => group.set(value)}
  {...rest} />
