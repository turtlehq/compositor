<script>
  import { getDialogContext } from './context.svelte.js'
  import { buildDialogCloseChildSpread } from '../spread-contract.js'
  import { INLINE_ICON_BUTTON } from '../surface-layout.js'
  import { PRESS_ICON_MOTION } from '../mount-motion.js'
  import { bindRefAttach, composeAttach } from '../bind-ref.js'

  let { ref = $bindable(null), child = undefined, id = undefined, class: className = '' } = $props()

  const ctx = getDialogContext()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  function closeProps(extra = {}) {
    return buildDialogCloseChildSpread(ctx, { id, class: className, ...extra })
  }
</script>

{#if child}
  {@render child({
    props: closeProps(),
    attachRef,
    attach: attachRef,
  })}
{:else}
  <button
    {@attach attachRef}
    role="button"
    {id}
    aria-label="Close dialog"
    class={[INLINE_ICON_BUTTON, 'size-6 rounded-md bg-secondary hover:bg-secondary/80', PRESS_ICON_MOTION, className]}
    onclick={() => ctx.setOpen(false)}>
    <icon name="x" class="size-3.5 text-secondary-foreground" />
  </button>
{/if}
