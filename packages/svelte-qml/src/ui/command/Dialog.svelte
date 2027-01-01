<script>
  // A command menu over the page, for a shortcut such as Cmd+K.
  import * as Dialog from '../dialog/index.js'
  import { cn } from '../cn.js'
  import Command from './Root.svelte'

  let {
    ref = $bindable(null),
    open = $bindable(false),
    value = $bindable(''),
    onOpenChange = undefined,
    /** For screen readers. */
    title = 'Command menu',
    showCloseButton = false,
    portalProps = {},
    class: className = '',
    children = undefined,
    ...rest
  } = $props()
</script>

<Dialog.Root bind:open {onOpenChange}>
  <Dialog.Content {portalProps} {showCloseButton} aria-label={title} class={cn('p-0 gap-0 overflow-hidden', className)}>
    <Command bind:ref bind:value label={title} class="bg-transparent h-auto" {...rest} {children} />
  </Dialog.Content>
</Dialog.Root>
