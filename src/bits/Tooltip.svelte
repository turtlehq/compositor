<script>
  import { Root, Trigger, Portal, Content } from './tooltip/index.js'

  let {
    text = '',
    side = 'top',
    align = 'center',
    sideOffset = 6,
    delayDuration = 250,
    children = undefined,
    class: className = '',
  } = $props()
</script>

<Root {delayDuration} {side} {align} {sideOffset}>
  <Trigger>
    {#snippet child({ props, attachTrigger })}
      <box {...props} {@attach attachTrigger} class="flex items-center">
        {#if children}
          {@render children()}
        {/if}
      </box>
    {/snippet}
  </Trigger>
  <Portal>
    <Content class={className}>
      <text class="text-popover-foreground text-xs">{text}</text>
    </Content>
  </Portal>
</Root>
