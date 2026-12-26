<script>
  import { Root, Portal, Overlay, Content, Title, Description, Close } from './dialog/index.js'
  import { SURFACE_BODY } from './surface-layout.js'

  let {
    open = $bindable(false),
    title = '',
    description = '',
    onOpenChange = undefined,
    children = undefined,
    class: className = '',
  } = $props()
</script>

<Root bind:open {onOpenChange}>
  <Portal>
    <Overlay>
      <Content class={className} aria-label={title || 'Dialog'} aria-description={description}>
        {#if title}
          <Title>
            <text class="text-popover-foreground text-sm font-semibold">{title}</text>
            <Close />
          </Title>
        {/if}
        {#if description}
          <Description>
            <text class={SURFACE_BODY}>{description}</text>
          </Description>
        {/if}
        {#if children}
          {@render children({ close: () => (open = false) })}
        {/if}
      </Content>
    </Overlay>
  </Portal>
</Root>
