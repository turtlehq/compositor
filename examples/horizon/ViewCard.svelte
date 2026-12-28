<script>
  import { PRESS_ICON_MOTION } from '../../src/bits/mount-motion.js'
  import { Button, Input } from '../../src/ui/index.js'

  // Module-level mount counter per viewId so every remount is observable in Qt tests.
  const mountCounts = new Map()

  let {
    viewId,
    title,
    value = '',
    onValueChange,
    onSplitH,
    onSplitV
  } = $props()

  function registerMount(id) {
    const next = (mountCounts.get(id) ?? 0) + 1
    mountCounts.set(id, next)
    return next
  }

  let mounts = $state(0)
  let seededFor = null
  $effect(() => {
    if (seededFor !== viewId) {
      seededFor = viewId
      mounts = registerMount(viewId)
    }
  })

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
  class="flex flex-col w-full h-full rounded border border-border bg-muted p-2 gap-2 overflow-hidden"
  objectName={`view-card-${viewId}`}>
  <box class="flex flex-row items-center justify-between gap-2 min-w-0">
    <box class="flex flex-row items-center gap-2 min-w-0">
      <text class="text-xs font-semibold text-foreground" objectName={`view-title-${viewId}`}>{title}</text>
      <text class="text-[11px] text-muted-foreground" objectName={`mount-${viewId}`}>{`m:${mounts}`}</text>
    </box>
    <box class="flex flex-row items-center gap-1 shrink-0">
      <Button
        variant="ghost"
        size="sm"
        class={`h-6 px-2 ${PRESS_ICON_MOTION}`}
        objectName={`split-h-${viewId}`}
        onclick={() => onSplitH?.()}><text class="text-xs text-muted-foreground">H</text></Button>
      <Button
        variant="ghost"
        size="sm"
        class={`h-6 px-2 ${PRESS_ICON_MOTION}`}
        objectName={`split-v-${viewId}`}
        onclick={() => onSplitV?.()}><text class="text-xs text-muted-foreground">V</text></Button>
    </box>
  </box>

  <Input
    objectName={`input-${viewId}`}
    placeholder={`Type in ${title}...`}
    bind:value={draft}
    oninput={handleInput}
    class="bg-accent text-foreground border-border" />
  <text class="text-[11px] text-muted-foreground" objectName={`echo-${viewId}`}>{draft || 'empty'}</text>
</box>
