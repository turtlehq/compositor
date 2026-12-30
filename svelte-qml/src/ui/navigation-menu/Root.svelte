<script>
  import { Root } from '../../bits/navigation-menu/index.js'
  import { cn } from '../cn.js'
  import { setViewportSetting } from './context.js'
  import Viewport from './Viewport.svelte'

  let {
    ref = $bindable(null),
    value = $bindable(''),
    /** One panel for all, which takes the size of what is in it. Otherwise each has its own. */
    viewport = true,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  setViewportSetting({
    get viewport() {
      return viewport
    },
  })
</script>

<Root bind:ref bind:value class={cn('relative flex w-max items-center', className)} {...rest}>
  {@render children?.()}
  {#if viewport}<Viewport />{/if}
</Root>
