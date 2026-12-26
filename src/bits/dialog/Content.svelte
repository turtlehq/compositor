<script>
  import { getDialogContext } from './context.svelte.js'
  import { registerDismissableLayer } from '../behaviors/dismissable.svelte.js'
  import { createFocusScope } from '../behaviors/focus-scope.svelte.js'
  import { DIALOG_CONTENT_MOTION } from '../mount-motion.js'
  import { mergeProps } from '../merge-props.js'
  import { bindRefAttach, composeAttach } from '../bind-ref.js'

  let {
    ref = $bindable(null),
    children = undefined,
    child = undefined,
    forceMount = false,
    id = undefined,
    class: className = '',
    'aria-label': ariaLabel = undefined,
    'aria-description': ariaDescription = undefined,
  } = $props()

  const ctx = getDialogContext()
  const p = ctx.presence
  let contentEl = null

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  function attachLayer(node) {
    contentEl = node
    const unsubDismiss = registerDismissableLayer({
      getContent: () => contentEl,
      onDismiss: () => ctx.setOpen(false),
    })
    const unsubFocus = createFocusScope({
      getContainer: () => contentEl,
    })
    return () => {
      unsubDismiss()
      unsubFocus()
      if (contentEl === node) contentEl = null
    }
  }

  const attachSurface = composeAttach(attachLayer, attachRef)

  function surfaceProps(extra = {}) {
    return mergeProps(
      {
        id,
        role: 'dialog',
        'aria-labelledby': ctx.titleId ?? undefined,
        'aria-describedby': ctx.descriptionId ?? undefined,
        'aria-label': ctx.titleId ? undefined : ariaLabel,
        'aria-description': ctx.descriptionId ? undefined : ariaDescription,
        'data-state': p.state,
        'data-starting-style': p.startingStyle ? '' : undefined,
        'data-ending-style': p.endingStyle ? '' : undefined,
        tabindex: -1,
        // In Qt only an element that listens is reported as clicked. Without this, a click
        // on the panel would count as one on the dark layer behind it, and close it.
        onclick: () => {},
        class: [
          'flex flex-col w-80 p-4 rounded-xl glass bg-popover border border-border shadow-2xl gap-3 cursor-default',
          DIALOG_CONTENT_MOTION,
          className,
        ],
      },
      extra,
    )
  }
</script>

{#if child && (forceMount || p.mounted)}
  {@render child({
    props: surfaceProps(),
    open: ctx.open,
    attach: attachSurface,
    attachLayer,
    attachRef,
  })}
{:else if p.mounted}
  <box {@attach attachSurface} {...surfaceProps()}>
    {@render children?.()}
  </box>
{/if}
