<script>
  let { class: className = '', children = undefined } = $props()
</script>

<text class={['text-zinc-400 text-xs leading-relaxed', className]}>
  {#if children}
    {@render children()}
  {/if}
</text>
