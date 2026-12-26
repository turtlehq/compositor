<script>
  let { altText = '', onclick = undefined, class: className = '', children = undefined } = $props()
</script>

<button
  type="button"
  class={['px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-600', className]}
  {onclick}>
  <text class="text-zinc-200 text-xs font-medium">{altText}</text>
  {#if children}
    {@render children()}
  {/if}
</button>
