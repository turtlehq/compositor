<script>
  // It takes the focus, keeps Tab inside, and gives the focus back.
  import { contains, getActiveNode } from '#platform'
  import PopupContent from '../popup/Content.svelte'
  import { mergeProps } from '../merge-props.js'
  import { askFirst } from '../popup/popup.svelte.js'
  import { createFocusScope } from '../behaviors/focus-scope.svelte.js'
  import { popoverContext } from './popover.svelte.js'

  let { ref = $bindable(null), trapFocus = true, onOpenAutoFocus = undefined, onCloseAutoFocus = undefined, ...rest } = $props()

  const root = popoverContext.get()
  const { popup } = root
  // It may come through a spread, and then changes with all of it.
  let trap = $derived(trapFocus)

  /** A press somewhere else may have taken the focus there. */
  function isElsewhere(node) {
    const at = getActiveNode()
    return Boolean(at) && at.tagName !== 'BODY' && !contains(node, at)
  }

  $effect(() => {
    const node = popup.content
    if (!node || !popup.open || root.byHover) return
    return createFocusScope({
      getContainer: () => node,
      trap,
      onOpen: () => askFirst(onOpenAutoFocus),
      onClose: () => askFirst(onCloseAutoFocus) && !isElsewhere(node),
    })
  })

  let own = $derived(
    mergeProps(
      {
        role: 'dialog',
        tabindex: -1,
        onpointerdown: () => root.keep(),
        onpointerenter: () => root.stay(),
        onpointerleave: () => root.leave(),
      },
      rest,
    ),
  )
</script>

<PopupContent bind:ref {popup} {...own} />
