<script>
  import { getDialogContext } from './context.svelte.js'

  let { id = 'bits-dialog-title', children = undefined, class: className = '' } = $props()

  const ctx = getDialogContext()

  $effect(() => {
    ctx.setTitleId(id)
    return () => ctx.setTitleId(null)
  })
</script>

<box {id} class={['flex items-center justify-between gap-2 w-full', className]}>
  <box role="heading" aria-level={2} class="flex flex-1 min-w-0 items-center justify-between gap-2">
    {@render children?.()}
  </box>
</box>
