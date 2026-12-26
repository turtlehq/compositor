<script>
  import { getCollapsibleContext } from './context.svelte.js'
  import { bindRefAttach } from '../bind-ref.js'

  let { ref = $bindable(null), child = undefined, children = undefined, forceMount = false, ...rest } = $props()

  const ctx = getCollapsibleContext()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let own = $derived({ ...rest, 'data-state': ctx.dataState })
</script>

{#if child && (forceMount || ctx.open)}
  {@render child({ props: own, open: ctx.open, attachRef, attach: attachRef })}
{:else if ctx.open}
  <box {@attach attachRef} {...own}>
    {@render children?.()}
  </box>
{/if}
