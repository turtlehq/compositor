<script>
  import { getDialogContext } from './context.svelte.js'

  let { id = 'bits-dialog-description', children = undefined, class: className = '' } = $props()

  const ctx = getDialogContext()

  $effect(() => {
    ctx.setDescriptionId(id)
    return () => ctx.setDescriptionId(null)
  })
</script>

<box {id} class={['w-full', className]}>
  {@render children?.()}
</box>
