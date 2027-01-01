<script>
  import { Root as ButtonRoot } from '../bits/button/index.js'
  import Part from './Part.svelte'
  import { badgeVariants } from './badge-variants.js'

  let { ref = $bindable(null), href = undefined, variant = 'default', class: className = '', children = undefined, ...rest } = $props()
</script>

{#if href}
  <ButtonRoot bind:ref {href} {...rest} class={badgeVariants({ variant, class: className })}>
    {@render children?.()}
  </ButtonRoot>
{:else}
  <Part bind:ref base={badgeVariants({ variant })} class={className} {...rest}>
    {@render children?.()}
  </Part>
{/if}

