<script>
  import * as Tooltip from '../../bits/tooltip/index.js'
  import { bindRefAttach, composeAttach } from '../../bits/bind-ref.js'
  import { mergeProps } from '../../bits/merge-props.js'
  import { cn } from '../cn.js'
  import { getMenuItem, useSidebar } from './context.svelte.js'

  let {
    ref = $bindable(null),
    isActive = false,
    variant = 'default',
    size = 'default',
    // Shown beside the icon when only icons are left.
    tooltip = undefined,
    child = undefined,
    children = undefined,
    class: className = '',
    ...rest
  } = $props()

  const sidebar = useSidebar()
  const item = getMenuItem()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  const SIZES = { default: 'h-8 text-sm', sm: 'h-7 text-xs', lg: 'h-12 text-sm' }

  let own = $derived({
    type: 'button',
    'data-active': String(isActive),
    'data-size': size,
    ...rest,
    class: cn(
      'flex w-full items-center gap-2 overflow-hidden rounded-md px-2 text-sidebar-foreground',
      'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent disabled:opacity-50',
      'data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:font-medium',
      variant === 'outline' && 'border border-sidebar-border bg-background',
      SIZES[size],
      item?.hasAction && 'pr-8',
      'group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:px-2',
      className,
    ),
  })
</script>

{#snippet button(props, attach)}
  {#if child}
    {@render child({ props, attach })}
  {:else}
    <button {@attach attach} {...props}>
      {@render children?.()}
    </button>
  {/if}
{/snippet}

{#if tooltip}
  <Tooltip.Root side="right" delayDuration={0}>
    <Tooltip.Trigger>
      {#snippet child({ props, attachTrigger })}
        {@render button(mergeProps(props, own), composeAttach(attachTrigger, attachRef))}
      {/snippet}
    </Tooltip.Trigger>
    {#if !sidebar.open && !sidebar.isMobile}
      <Tooltip.Portal>
        <Tooltip.Content>
          <text class="text-xs text-popover-foreground">{tooltip}</text>
        </Tooltip.Content>
      </Tooltip.Portal>
    {/if}
  </Tooltip.Root>
{:else}
  {@render button(own, attachRef)}
{/if}
