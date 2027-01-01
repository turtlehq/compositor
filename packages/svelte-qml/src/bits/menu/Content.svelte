<script>
  import { untrack } from 'svelte'
  import { focus } from '#platform'
  import PopupContent from '../popup/Content.svelte'
  import { mergeProps } from '../merge-props.js'
  import { askFirst } from '../popup/popup.svelte.js'
  import { menuContext } from './menu.svelte.js'

  let { ref = $bindable(null), loop = false, onOpenAutoFocus = undefined, onCloseAutoFocus = undefined, ...rest } = $props()

  const menu = menuContext.get()
  const { popup } = menu

  $effect(() => {
    menu.loop = loop
  })

  $effect(() => {
    if (!popup.content || !popup.open) return
    // Its items are only now being put in it.
    let there = true
    queueMicrotask(() => {
      if (!there || !askFirst(onOpenAutoFocus)) return
      if (menu.byKey) menu.focusFirst()
      else if (!menu.parent) focus(popup.content, { preventScroll: true })
    })
    return () => {
      there = false
    }
  })

  // Not when the effect above is cleaned up: Svelte then still shows what was before.
  let opened = false
  $effect(() => {
    if (popup.open) return void (opened = true)
    if (opened && !menu.parent) untrack(() => menu.giveBack(onCloseAutoFocus))
    opened = false
  })

  let props = $derived(
    mergeProps(
      {
        role: 'menu',
        'aria-orientation': 'vertical',
        'aria-labelledby': menu.labelledBy,
        tabindex: -1,
        [`data-${menu.name}-${menu.parent ? 'sub-' : ''}content`]: '',
        onkeydown: (event) => menu.onKeyDown(event),
      },
      rest,
    ),
  )
</script>

<PopupContent
  bind:ref
  {popup}
  {...props}
  getInside={() => menu.parentPanels()}
  onDismiss={(event) => {
    // Escape goes back one menu, a press outside closes them all.
    if (event.type !== 'keydown') menu.root.popup.close()
    else {
      popup.close()
      if (menu.parent) focus(popup.trigger, { preventScroll: true })
    }
  }} />
