<script>
  import { PRESS_MOTION } from '../mount-motion.js'

  let { altText = '', onclick = undefined, class: className = '', children = undefined } = $props()
</script>

<button
  type="button"
  class={['px-2 py-1 rounded-md bg-secondary hover:bg-secondary/80 border border-border', PRESS_MOTION, className]}
  {onclick}>
  <text class="text-secondary-foreground text-xs font-medium">{altText}</text>
  {#if children}
    {@render children()}
  {/if}
</button>
