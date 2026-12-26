<script>
  import { getDatePickerContext } from './context.svelte.js'

  let { children = undefined } = $props()
  const ctx = getDatePickerContext()
</script>

{#if ctx.presence.mounted}
  <portal>
    {@render children?.()}
  </portal>
{/if}
