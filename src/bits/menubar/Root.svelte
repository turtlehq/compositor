<script>
  import Part from '../Part.svelte'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { menubarContext } from './context.js'

  let {
    ref = $bindable(null),
    value = $bindable(''),
    onValueChange = undefined,
    loop = true,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const roving = new RovingFocus({ orientation: 'horizontal', loop: () => loop })
  const menus = new Map() // by value

  function set(next) {
    if (value === next) return
    const last = value
    value = next
    menus.get(last)?.onOpenChange?.(false)
    menus.get(next)?.onOpenChange?.(true)
    onValueChange?.(next)
  }

  menubarContext.set({
    roving,
    set,
    get value() {
      return value
    },
    add(id, entry) {
      menus.set(id, entry)
      return () => menus.delete(id)
    },
    open(id, byKey) {
      const { menu } = menus.get(id)
      menu.byKey = byKey
      menu.rest(byKey)
      roving.activeId = id
      set(id)
    },
    /** The menu beside the one that is open. */
    step(by) {
      const ids = roving.getEnabled().map((item) => item.id)
      const at = ids.indexOf(value) + by
      const next = loop ? ids[(at + ids.length) % ids.length] : ids[at]
      if (next !== undefined && next !== value) this.open(next, true)
    },
  })

  let own = $derived({ role: 'menubar', 'data-menubar-root': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
