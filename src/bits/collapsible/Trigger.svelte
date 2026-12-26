<script>
  import { getCollapsibleContext } from './context.svelte.js'
  import { buildCollapsibleTriggerSpread } from '../spread-contract.js'
  import { bindRefAttach } from '../bind-ref.js'

  let { ref = $bindable(null), child = undefined, children = undefined, ...rest } = $props()

  const ctx = getCollapsibleContext()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let own = $derived(buildCollapsibleTriggerSpread(ctx, rest))
</script>

{#if child}
  {@render child({ props: own, open: ctx.open, attachRef, attach: attachRef })}
{:else}
  <button {@attach attachRef} {...own}>
    {@render children?.()}
  </button>
{/if}
