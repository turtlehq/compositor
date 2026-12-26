<script>
  import { getDialogContext } from './context.svelte.js'
  import { buildDialogTriggerSpread } from '../spread-contract.js'
  import { bindRefAttach, composeAttach } from '../bind-ref.js'

  let { ref = $bindable(null), child = undefined, id = undefined, class: className = '' } = $props()

  const ctx = getDialogContext()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  function attachTrigger(node) {
    ctx.setTriggerAnchor(node)
    return () => ctx.clearTriggerAnchor(node)
  }

  function triggerProps(extra = {}) {
    return buildDialogTriggerSpread(ctx, { id, class: className, ...extra })
  }
</script>

{#if child}
  {@render child({
    props: triggerProps(),
    attachTrigger,
    attachRef,
    attach: composeAttach(attachTrigger, attachRef),
  })}
{/if}
