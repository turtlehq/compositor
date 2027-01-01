<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), errors = undefined, class: className = '', children = undefined, ...rest } = $props()

  let messages = $derived.by(() => {
    if (!Array.isArray(errors)) return []
    const seen = new Set()
    const out = []
    for (const item of errors) {
      const msg = typeof item === 'string' ? item : item?.message
      if (!msg || seen.has(msg)) continue
      seen.add(msg)
      out.push(msg)
    }
    return out
  })
</script>

{#if children || messages.length > 0}
  <Part bind:ref role="alert" base="flex flex-col gap-1 text-xs font-normal text-destructive" class={className} {...rest}>
    {#if children}
      {@render children()}
    {:else}
      {#each messages as msg (msg)}
        <text class="text-xs text-destructive">{msg}</text>
      {/each}
    {/if}
  </Part>
{/if}
