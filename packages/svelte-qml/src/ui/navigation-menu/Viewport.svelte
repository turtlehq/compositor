<script>
  import { Viewport } from '../../bits/navigation-menu/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from './classes.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<!-- The border is around the size of the panel, not in it. -->
<box class="absolute left-0 top-10 z-50">
  <Viewport
    bind:ref
    class={cn(
      PANEL,
      'w-[var(--bits-navigation-menu-viewport-width)] h-[var(--bits-navigation-menu-viewport-height)] box-content overflow-hidden',
      className,
    )}
    {...rest} />
</box>
