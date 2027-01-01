<script>
  let { content, context = {} } = $props()
  let resolved = $derived(typeof content === 'function' ? content(context) : content)
</script>

{#if resolved?.__sqSnippet}
  {@render resolved.snippet(resolved.props)}
{:else}
  <text>{String(resolved ?? '')}</text>
{/if}

