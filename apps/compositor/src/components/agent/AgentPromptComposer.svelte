<script>
  // Example PromptInput UX with compositor MentionInput (@ mentions + slash).
  import Button from '@turtle/svelte-qml/ui/Button.svelte'
  import MentionInput from '@turtle/svelte-qml/ui/entity/MentionInput.svelte'

  let {
    value = $bindable(''),
    placeholder = 'Ask or tell me something',
    busy = false,
    canSend = true,
    stageBus = null,
    onsend = (_text) => {},
    oncancel = () => {},
  } = $props()

  let disabled = $derived(!busy && (!value.trim() || !canSend))

  function submit(fromInput) {
    const text = String(typeof fromInput === 'string' ? fromInput : value).trim()
    if (!text) return
    if (!busy && !canSend) return
    onsend(text)
    queueMicrotask(() => {
      if (!value.trim()) value = ''
    })
  }
</script>

<box
  objectName="agent-composer"
  class="flex w-full flex-col rounded-xl border border-[var(--hl-border-subtle)] bg-[var(--hl-layer3muted)] px-2 pt-1.5 pb-1.5 shrink-0">
  <MentionInput
    bind:value
    objectName="agent-prompt-input"
    ariaLabel="Message turtle-agent"
    popupObjectName="mention-popup"
    popupSide="top"
    resolve={(q, ctx) => {
      const res = stageBus?.runCommand?.('entity.resolve', {
        query: q,
        surface: ctx?.surface ?? 'mention',
        limit: ctx?.limit ?? 8,
      })
      return res && res.ok && res.data && Array.isArray(res.data.items) ? res.data.items : []
    }}
    {placeholder}
    class="min-h-[32px] max-h-28 w-full border-0 bg-transparent px-1 py-0.5 text-[11px] leading-relaxed text-[var(--hl-fg)] placeholder:text-[var(--hl-muted)]"
    onSubmit={(t) => submit(t)} />
  <box class="flex items-center justify-end gap-2 pt-0.5">
    <Button
      objectName="agent-send-btn"
      variant={disabled ? 'secondary' : 'default'}
      class={['h-7 w-7 rounded-lg shrink-0', disabled && 'opacity-60']}
      aria-label={busy ? 'Stop' : 'Send'}
      disabled={disabled && !busy}
      onclick={() => (busy ? oncancel() : submit())}>
      <icon
        name={busy ? 'square' : 'arrow-up'}
        class={['size-3.5', disabled && !busy ? 'text-[var(--hl-muted)]' : 'text-primary-foreground']} />
    </Button>
  </box>
</box>