<script>
  import { NextButton } from '../../bits/pagination/index.js'
  import { buttonVariants } from '../button-variants.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<NextButton bind:ref aria-label="Go to next page" class={buttonVariants({ variant: 'ghost', class: cn('gap-1 pr-2.5', className) })} {...rest}>
  {#if children}
    {@render children()}
  {:else}
    <text>Next</text>
    <icon name="chevron-right" class="size-4" />
  {/if}
</NextButton>
