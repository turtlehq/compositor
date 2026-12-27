<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { createFocusScope } from '../behaviors/focus-scope.svelte.js'
  import { registerDismissableLayer } from '../behaviors/dismissable.svelte.js'
  import { askFirst } from '../popup/popup.svelte.js'
  import { setElementCssVars } from '../sync-css-vars.js'
  import { dialogContext } from './dialog.svelte.js'

  /* eslint-disable no-unused-vars */
  let {
    ref = $bindable(null),
    forceMount = false,
    trapFocus = true,
    /** Alert dialog takes the focus itself, so that Enter doesn't answer it. */
    focusSelf = false,
    onOpenAutoFocus = undefined,
    onCloseAutoFocus = undefined,
    onEscapeKeydown = undefined,
    escapeKeydownBehavior = 'close',
    onInteractOutside = undefined,
    interactOutsideBehavior = 'close',
    child = undefined,
    children = undefined,
    // Bits UI has these too. Here they do nothing, and mustn't end up on the element.
    preventScroll: _1,
    preventOverflowTextSelection: _2,
    preventBodyPointerEvents: _3,
    restoreScrollDelay: _4,
    onFocusOutside: _5,
    ...rest
  } = $props()

  const root = dialogContext.get()
  const { presence } = root

  function attach(node) {
    root.content = node
    return () => {
      if (root.content === node) root.content = null
    }
  }

  $effect(() => {
    if (root.content) setElementCssVars(root.content, { '--bits-dialog-depth': String(root.depth), '--bits-dialog-nested-count': String(root.nestedOpen) })
  })

  // These may come through a spread, and then change with all of it. Only a real change may
  // take the focus again.
  let trap = $derived(trapFocus)
  let self = $derived(focusSelf)
  let onEscape = $derived(escapeKeydownBehavior)
  let onOutside = $derived(interactOutsideBehavior)

  // Only while it is open: one on its way out has given the focus back.
  $effect(() => {
    const node = root.content
    if (!node || !root.open) return
    const offFocus = createFocusScope({
      getContainer: () => node,
      trap,
      initialFocus: self ? () => node : undefined,
      onOpen: () => askFirst(onOpenAutoFocus),
      onClose: () => askFirst(onCloseAutoFocus),
    })
    const offLayer = registerDismissableLayer({
      getContent: () => node,
      escapeKeydownBehavior: onEscape,
      interactOutsideBehavior: onOutside,
      onDismiss: (event) => {
        const before = event.defaultPrevented
        ;(event.type === 'keydown' ? onEscapeKeydown : onInteractOutside)?.(event)
        if (event.defaultPrevented && !before) return
        root.close()
      },
    })
    return () => {
      offLayer()
      offFocus()
    }
  })

  let own = $derived(
    mergeProps(
      {
        id: root.id,
        role: root.name === 'alert-dialog' ? 'alertdialog' : 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': root.titleId ?? undefined,
        'aria-describedby': root.descriptionId ?? undefined,
        tabindex: -1,
        'data-state': root.state,
        'data-starting-style': flag(presence.startingStyle),
        'data-ending-style': flag(presence.endingStyle),
        'data-nested': flag(root.parent),
        'data-nested-open': flag(root.nestedOpen > 0),
        [`data-${root.name}-content`]: '',
        // In Qt only an element that listens is reported as clicked. Without this, a click
        // on the panel would reach what is behind it.
        onclick: () => {},
      },
      rest,
    ),
  )
</script>

{#if forceMount || presence.mounted}
  <Part bind:ref props={own} {attach} told={{ open: root.open }} {child} {children} />
{/if}
