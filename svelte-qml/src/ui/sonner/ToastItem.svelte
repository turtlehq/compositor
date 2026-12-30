<script>
  import { Presence } from '../../bits/behaviors/presence.svelte.js'
  import { TOAST_EXIT_MS, TOAST_MOTION } from '../../bits/mount-motion.js'
  import { dismissToast } from './state.svelte.js'

  let { item, closeButton = false } = $props()

  const ICONS = {
    success: { name: 'check', cls: 'text-primary' },
    error: { name: 'alert-circle', cls: 'text-destructive' },
    warning: { name: 'alert-triangle', cls: 'text-foreground' },
    info: { name: 'info', cls: 'text-foreground' },
    loading: { name: 'loader', cls: 'text-muted-foreground animate-spin' },
  }

  const presence = new Presence(false, TOAST_EXIT_MS)
  $effect(() => {
    presence.setPresent(item.open)
  })
  $effect(() => () => presence.destroy())

  let meta = $derived(ICONS[item.type] ?? null)

  function runAction() {
    item.action?.onClick?.()
    dismissToast(item.id)
  }

  function runCancel() {
    item.cancel?.onClick?.()
    dismissToast(item.id)
  }
</script>

{#if presence.mounted}
  <box
    data-state={presence.state}
    data-sonner-toast=""
    data-type={item.type}
    objectName={item.id}
    role={item.type === 'error' ? 'alert' : 'status'}
    aria-live={item.type === 'error' ? 'assertive' : 'polite'}
    class={[
      'pointer-events-auto flex items-center gap-3 w-full max-w-sm shrink-0 rounded-xl border border-border bg-popover px-3.5 py-3 shadow-2xl',
      item.type === 'error' ? 'above-glass border-destructive' : 'glass border-border',
      TOAST_MOTION,
    ]}>
    {#if meta}
      <icon name={meta.name} class={['size-4 shrink-0', meta.cls]} />
    {/if}

    <box class="flex flex-1 flex-col gap-0.5 min-w-0">
      {#if item.title}
        <text class="text-xs font-semibold text-popover-foreground">{item.title}</text>
      {/if}
      {#if item.description}
        <text class="text-xs text-muted-foreground leading-relaxed">{item.description}</text>
      {/if}
    </box>

    {#if item.cancel}
      <button
        type="button"
        class="flex shrink-0 items-center justify-center rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        onclick={runCancel}>
        <text>{item.cancel.label}</text>
      </button>
    {/if}

    {#if item.action}
      <button
        type="button"
        class="flex shrink-0 items-center justify-center rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        onclick={runAction}>
        <text>{item.action.label}</text>
      </button>
    {/if}

    {#if closeButton && item.dismissible}
      <button
        type="button"
        aria-label="Close toast"
        class="flex shrink-0 items-center justify-center size-6 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        onclick={() => dismissToast(item.id)}>
        <icon name="x" class="size-3.5" />
      </button>
    {/if}
  </box>
{/if}

