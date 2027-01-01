<script>
  import { openUrl } from '#platform'
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { askFirst } from '../popup/popup.svelte.js'
  import { navigationContext, navigationItemContext } from './navigation-menu.svelte.js'

  let {
    ref = $bindable(null),
    href = undefined,
    /** The page it goes to is the one that is shown. */
    active = false,
    onSelect = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const nav = navigationContext.get()
  const item = navigationItemContext.find()
  const id = uniqueId('navigation-link')
  // One in the row takes part in its arrow keys. One in a panel is the panel's.
  let inRow = $derived(Boolean(item && item.nav === nav && !item.panel))
  let focused = $state(false)

  const attach = (node) => (inRow ? nav.roving.item(() => id)(node) : undefined)

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        role: 'link',
        'aria-current': active ? 'page' : undefined,
        'data-active': flag(active),
        'data-focused': flag(focused),
        'data-navigation-menu-link': '',
        onclick: (event) => {
          if (!askFirst(onSelect)) return
          if (href) openUrl(href)
          if (!event.metaKey) nav.top.dismiss()
        },
        onpointerenter: () => {
          if (inRow && nav.value && nav.item(nav.value)?.openOnHover) nav.set('')
        },
        onfocus: () => {
          focused = true
          if (inRow) nav.roving.activeId = id
        },
        onblur: () => (focused = false),
        onkeydown: (event) => {
          if (inRow && !event.defaultPrevented) nav.roving.handleKeyDown(event)
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} {child} {children} />
