<script>
  import { PrevButton } from '../../bits/pagination/index.js'
  import { buttonVariants } from '../button-variants.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<PrevButton bind:ref aria-label="Go to previous page" class={buttonVariants({ variant: 'ghost', class: cn('gap-1 pl-2.5', className) })} {...rest}>
  {#if children}
    {@render children()}
  {:else}
    <icon name="chevron-left" class="size-4" />
    <text>Previous</text>
  {/if}
</PrevButton>
