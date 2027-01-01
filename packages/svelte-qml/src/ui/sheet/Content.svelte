<script>
  import { Content, Portal } from '../../bits/dialog/index.js'
  import CloseButton from '../dialog/CloseButton.svelte'
  import Overlay from '../dialog/Overlay.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    side = 'right',
    showCloseButton = true,
    portalProps = {},
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  // `pt-safe` and the like keep what is inside clear of a notch and a phone's home bar.
  const SIDES = {
    left: 'inset-y-0 left-0 w-72 border-r pt-safe pb-safe pl-safe motion-safe:data-[starting-style]:-translate-x-full motion-safe:data-[ending-style]:-translate-x-full',
    right: 'inset-y-0 right-0 w-72 border-l pt-safe pb-safe pr-safe motion-safe:data-[starting-style]:translate-x-full motion-safe:data-[ending-style]:translate-x-full',
    top: 'inset-x-0 top-0 border-b px-safe pt-safe motion-safe:data-[starting-style]:-translate-y-full motion-safe:data-[ending-style]:-translate-y-full',
    bottom:
      'inset-x-0 bottom-0 border-t px-safe pb-safe motion-safe:data-[starting-style]:translate-y-full motion-safe:data-[ending-style]:translate-y-full',
  }
  // The 150 ms is how long a dialog waits before it goes: DIALOG_EXIT_MS.
  const MOTION =
    'motion-safe:transition-transform motion-safe:ease-out motion-safe:duration-300 motion-safe:data-[ending-style]:duration-150'
</script>

<Portal {...portalProps}>
  <Overlay>
    <Content
      bind:ref
      data-side={side}
      class={cn('absolute flex flex-col bg-background border-border shadow-lg cursor-default', SIDES[side], MOTION, className)}
      {...rest}>
      {@render children?.()}
      {#if showCloseButton}<CloseButton class="absolute right-3 top-3" />{/if}
    </Content>
  </Overlay>
</Portal>
