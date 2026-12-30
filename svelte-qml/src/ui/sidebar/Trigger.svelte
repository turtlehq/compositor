<script>
  import Button from '../Button.svelte'
  import { cn } from '../cn.js'
  import { useSidebar } from './context.svelte.js'

  let { ref = $bindable(null), onclick = undefined, class: className = '', children = undefined, ...rest } = $props()

  const sidebar = useSidebar()
</script>

<Button
  bind:ref
  variant="ghost"
  size="icon"
  aria-label="Toggle sidebar"
  aria-expanded={sidebar.isMobile ? sidebar.openMobile : sidebar.open}
  class={cn('size-8', className)}
  {...rest}
  onclick={(event) => {
    onclick?.(event)
    sidebar.toggle()
  }}>
  {#if children}
    {@render children()}
  {:else}
    <icon name="panel-left" class="size-4" />
  {/if}
</Button>
