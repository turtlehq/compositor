<script>
  import { untrack } from 'svelte'
  import { uniqueId } from '../context.js'
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { Menu, menuContext } from '../menu/menu.svelte.js'
  import { menubarContext, menubarMenuContext } from './context.js'

  const own = uniqueId('menubar-menu')
  let { value = own, onOpenChange = undefined, children = undefined } = $props()

  const bar = menubarContext.get()
  const popup = new Popup({
    name: 'menubar',
    open: () => bar.value === value,
    setOpen: (next) => {
      if (next) bar.set(value)
      else if (bar.value === value) bar.set('')
    },
  })
  const menu = new Menu({
    popup,
    onSideways: (by) => bar.step(by),
    // Not when another menu of the bar takes its place.
    returnTo: () => (bar.value ? null : popup.trigger),
  })
  popupContext.set(popup)
  menuContext.set(menu)
  menubarMenuContext.set({
    get value() {
      return value
    },
  })

  const entry = { menu, onOpenChange: (open) => onOpenChange?.(open) }
  $effect(() => {
    const id = value
    return untrack(() => bar.add(id, entry))
  })
</script>

{@render children?.()}
