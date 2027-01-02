<script>
  import Part from '../Part.svelte'
  import Button from '../Button.svelte'
  import { cn } from '../cn.js'
  import { approvalState, normalizeStatus } from './model.js'

  let {
    ref = $bindable(null),
    status = 'waiting',
    title = undefined,
    description = undefined,
    preview = [],
    busy = false,
    onapprove = undefined,
    ondecline = undefined,
    approveLabel = 'Approve',
    declineLabel = 'Decline',
    approveObjectName = undefined,
    declineObjectName = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let state = $derived(approvalState(status))
  let waiting = $derived(state === 'waiting')
  let lines = $derived(Array.isArray(preview) ? preview.map(String) : preview ? String(preview).split('\n') : [])
  let heading = $derived(title ?? (waiting ? 'Approval required' : state === 'granted' ? 'Approved' : 'Declined'))
  let mark = $derived(
    state === 'granted' ? 'text-green' : state === 'declined' ? 'text-destructive' : 'text-yellow'
  )
  let icon = $derived(state === 'granted' ? 'check' : state === 'declined' ? 'x' : 'timer')
  let dotKey = $derived(normalizeStatus(state === 'granted' ? 'success' : state === 'declined' ? 'rejected' : 'waiting'))
</script>

<Part
  bind:ref
  data-slot="trace-approval"
  data-status={dotKey}
  base={cn(
    'flex w-full min-w-0 flex-col gap-2.5 rounded-xl border px-3.5 py-3',
    waiting ? 'border-yellow/40 bg-yellow/5' : state === 'granted' ? 'border-green/40 bg-green/5' : 'border-destructive/40 bg-destructive/5',
  )}
  class={className}
  {...rest}>
  <box class="flex w-full min-w-0 flex-row items-center gap-2">
    <icon name={icon} class={cn('size-4 shrink-0', mark)} />
    <text class="min-w-0 flex-1 text-sm font-medium text-foreground">{heading}</text>
  </box>
  {#if description}
    <text class="text-xs leading-relaxed text-muted-foreground">{description}</text>
  {/if}
  {#if lines.length > 0}
    <box class="flex w-full min-w-0 flex-col gap-1 rounded-lg border border-border bg-muted/50 px-3 py-2">
      {#each lines as line, index (index)}
        <text class="min-w-0 break-words font-mono text-xs leading-relaxed text-foreground">{line}</text>
      {/each}
    </box>
  {/if}
  {@render children?.()}
  {#if waiting && (onapprove || ondecline)}
    <box class="flex w-full min-w-0 flex-row flex-wrap items-center justify-end gap-2">
      {#if ondecline}
        <Button
          variant="outline"
          size="sm"
          objectName={declineObjectName}
          {busy}
          onclick={() => ondecline?.()}><text>{declineLabel}</text></Button>
      {/if}
      {#if onapprove}
        <Button
          variant="default"
          size="sm"
          objectName={approveObjectName}
          {busy}
          onclick={() => onapprove?.()}><text>{approveLabel}</text></Button>
      {/if}
    </box>
  {/if}
</Part>
