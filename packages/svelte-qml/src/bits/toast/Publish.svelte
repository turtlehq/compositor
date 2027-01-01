<script>
  import { useToast } from './use-toast.svelte.js'

  let {
    title = '',
    description = '',
    duration = undefined,
    variant = undefined,
    class: className = '',
    children = undefined,
  } = $props()

  const { publish } = useToast()
</script>

<button type="button" class={className} onclick={() => publish({ title, description, duration, variant })}>
  {#if children}
    {@render children()}
  {/if}
</button>
