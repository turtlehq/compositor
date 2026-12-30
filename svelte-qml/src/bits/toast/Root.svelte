<script>
  import { getToastContext } from './context.svelte.js'
  import { Presence } from '../behaviors/presence.svelte.js'
  import { TOAST_EXIT_MS, TOAST_MOTION } from '../mount-motion.js'
  import Close from './Close.svelte'
  import { SURFACE_BODY } from '../surface-layout.js'

  /** @type {{ toast: import('./context.svelte.js').ToastRecord, children?: import('svelte').Snippet }} */
  let { toast, children = undefined, class: className = '' } = $props()

  const ctx = getToastContext()
  const presence = new Presence(false, TOAST_EXIT_MS)

  $effect(() => {
    presence.setPresent(toast.open)
  })

  $effect(() => () => presence.destroy())
</script>

{#if presence.mounted}
  <box
    data-state={presence.state}
    data-swipe-direction={ctx.swipeDirection}
    class={[
      'pointer-events-auto flex flex-col gap-1 w-full max-w-sm shrink-0 rounded-xl border px-3 py-2.5 shadow-2xl',
      'bg-popover',
      TOAST_MOTION,
      // Glass has no border to color.
      toast.variant === 'destructive' ? 'above-glass border-destructive' : 'glass border-border',
      className,
    ]}
    role="status"
    aria-live="polite"
    aria-atomic="true">
    {#if children}
      {@render children()}
    {:else}
      <box class="flex items-start justify-between gap-2 w-full">
        <box class="flex flex-col gap-0.5 flex-1">
          {#if toast.title}
            <text class="text-popover-foreground text-xs font-semibold">{toast.title}</text>
          {/if}
          {#if toast.description}
            <text class={SURFACE_BODY}>{toast.description}</text>
          {/if}
        </box>
        <Close toastId={toast.id} />
      </box>
    {/if}
  </box>
{/if}
