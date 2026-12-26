<script>
  let { class: className = '', children = undefined } = $props()
</script>

<text class={['text-zinc-100 text-xs font-semibold', className]}>
  {#if children}
    {@render children()}
  {/if}
</text>
