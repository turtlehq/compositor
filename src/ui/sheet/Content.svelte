<script>
  import * as Dialog from '../../bits/dialog/index.js'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    side = 'right',
    close = true,
    class: className = '',
    children = undefined,
    'aria-label': ariaLabel = undefined,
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

<Dialog.Portal>
  <Dialog.Overlay>
    <Dialog.Content bind:ref aria-label={ariaLabel}>
      {#snippet child({ props, attach })}
        <box
          {@attach attach}
          {...props}
          data-side={side}
          class={cn('absolute flex flex-col bg-background border-border shadow-lg cursor-default', SIDES[side], MOTION, className)}>
          {@render children?.()}
          {#if close}
            <Dialog.Close class="absolute right-3 top-3" />
          {/if}
        </box>
      {/snippet}
    </Dialog.Content>
  </Dialog.Overlay>
</Dialog.Portal>
