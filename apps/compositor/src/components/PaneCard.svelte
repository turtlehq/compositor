<script>
  import Button from '@turtle/svelte-qml/ui/Button.svelte'
  import Input from '@turtle/svelte-qml/ui/Input.svelte'

  // Module-level mount counter so every remount of a pane id is observable in Qt tests.
  const mountCounts = new Map()

  let {
    paneId,
    title,
    value = '',
    onValueChange,
    onSplitH,
    onSplitV,
    onClose,
    canClose = true
  } = $props()

  const nextCount = (mountCounts.get(paneId) ?? 0) + 1
  mountCounts.set(paneId, nextCount)
  const mounts = nextCount

  let draft = $state('')
  $effect(() => {
    draft = value
  })

  function handleInput(ev) {
    const next = ev?.target?.value ?? draft
    draft = next
    onValueChange?.(next)
  }
</script>

<box
  class="flex flex-col w-full h-full rounded-md border border-border bg-card overflow-hidden p-2 gap-2"
  objectName={`card-${paneId}`}>
  <box class="flex flex-row items-center justify-between gap-2 min-w-0">
    <box class="flex flex-row items-center gap-2 min-w-0">
      <text class="text-xs font-semibold text-foreground" objectName={`title-${paneId}`}>{title}</text>
      <text class="text-[11px] text-muted-foreground" objectName={`mount-${paneId}`}>{`m:${mounts}`}</text>
    </box>
    <box class="flex flex-row items-center gap-1 shrink-0">
      <Button
        variant="ghost"
        size="sm"
        class="h-6 px-2"
        objectName={`split-h-${paneId}`}
        onclick={() => onSplitH?.()}><text class="text-xs text-muted-foreground">H</text></Button>
      <Button
        variant="ghost"
        size="sm"
        class="h-6 px-2"
        objectName={`split-v-${paneId}`}
        onclick={() => onSplitV?.()}><text class="text-xs text-muted-foreground">V</text></Button>
      {#if canClose}
        <Button
          variant="ghost"
          size="sm"
          class="h-6 px-2"
          objectName={`close-${paneId}`}
          onclick={() => onClose?.()}><text class="text-xs text-muted-foreground">×</text></Button>
      {/if}
    </box>
  </box>

  <box class="flex flex-col flex-1 min-h-0 rounded border border-border bg-muted p-2 gap-2">
    <Input
      objectName={`input-${paneId}`}
      placeholder={`Type in ${title}...`}
      bind:value={draft}
      oninput={handleInput}
      class="bg-accent text-foreground border-border" />
    <text class="text-[11px] text-muted-foreground" objectName={`echo-${paneId}`}>{draft || 'empty'}</text>
  </box>
</box>

