<script>
  import { Page } from '../../bits/pagination/index.js'
  import { buttonVariants } from '../button-variants.js'

  let { ref = $bindable(null), page, isActive = false, size = 'icon', class: className = '', children = undefined, ...rest } = $props()
</script>

<Page bind:ref {page} class={buttonVariants({ variant: isActive ? 'outline' : 'ghost', size, class: className })} {...rest}>
  {#if children}
    {@render children()}
  {:else}
    <text>{String(page.value)}</text>
  {/if}
</Page>
