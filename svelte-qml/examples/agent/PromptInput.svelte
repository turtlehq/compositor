<script>
  import { Button, Textarea } from '../../src/ui/index.js'

  let {
    value = $bindable(''),
    placeholder = 'Ask or tell me something',
    busy = false,
    canSend = true,
    onsend = () => {},
    oncancel = () => {},
  } = $props()

  let disabled = $derived(!busy && (!value.trim() || !canSend))

  function submit() {
    if (disabled) return
    onsend()
    // Qt's TextEdit inserts a newline after Keys.onPressed; clear any leftover whitespace.
    queueMicrotask(() => {
      if (!value.trim()) value = ''
    })
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault?.()
      submit()
    }
  }
</script>

<box class="flex w-full flex-col rounded-2xl border border-border bg-card px-3 pt-2.5 pb-2">
  <Textarea
    bind:value
    class="min-h-[44px] max-h-36 w-full border-0 bg-transparent px-1 py-1 text-sm leading-relaxed text-foreground placeholder-muted-foreground focus:border-transparent"
    {placeholder}
    aria-label="Message"
    onkeydown={onKeyDown} />
  <box class="flex items-center justify-between gap-2 pt-1.5">
    <text class="px-1 text-xs text-muted-foreground select-none">Enter to send · Shift+Enter newline</text>
    <Button
      objectName="send"
      size="icon-sm"
      variant={disabled ? 'secondary' : 'default'}
      class={[
        'size-8 rounded-xl motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.95]',
        disabled && 'opacity-60',
      ]}
      aria-label={busy ? 'Stop' : 'Send'}
      {disabled}
      onclick={() => (busy ? oncancel() : submit())}>
      <icon
        name={busy ? 'square' : 'arrow-up'}
        class={['size-4', disabled ? 'text-muted-foreground' : 'text-primary-foreground']} />
    </Button>
  </box>
</box>
