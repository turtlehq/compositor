<script>
  // In-compositor data-plane Problems panel (Qt + Web parity).
  // Displays validation, shortcut, formula, stage, and Trellis sync diagnostics
  // with Copy fix prompt, Sync, Dismiss, and Clear actions.
  import { copyText } from '#platform'
  import { HL_GLASS } from '../theme/palette.js'

  let {
    problems = [],
    trellisStatus = { connected: false, url: null, profile: 'default', lane: null, lastError: null },
    undoEntry = null,
    isGlass = true,
    fixPrompt = '',
    onUndo = () => {},
    onSync = () => {},
    onDismiss = () => {},
    onClear = () => {},
    onClose = () => {}
  } = $props()

  let copied = $state(false)
  let copyTimer = 0

  function handleCopyPrompt() {
    const text = String(fixPrompt || '')
    try {
      const res = copyText(text)
      if (res && typeof res.catch === 'function') res.catch(() => {})
    } catch {
      /* ignore clipboard refusal in headless mode */
    }
    copied = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied = false
      copyTimer = 0
    }, 1500)
  }

  $effect(() => {
    return () => {
      if (copyTimer) clearTimeout(copyTimer)
    }
  })

  const cardClass = $derived(
    `fixed right-3 top-10 z-[65] flex flex-col w-[min(460px,92vw)] max-h-[min(420px,70vh)] rounded-lg border overflow-hidden ${
      isGlass
        ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]`
        : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'
    }`
  )
  const actionBtnClass =
    'flex flex-row items-center h-6 px-2 rounded border border-[var(--hl-border-subtle)] bg-[var(--hl-layer3muted)] text-[11px] font-medium text-[var(--hl-muted)] hover:bg-[var(--hl-layer3hover)] hover:text-[var(--hl-fg)]'
</script>

<box objectName="problems-panel" role="dialog" aria-label="Problems" class={cardClass}>
  <box class="flex flex-row items-center gap-2 px-3 py-2 border-b border-[var(--hl-border-subtle)] shrink-0">
    <text class="text-[12px] font-semibold text-[var(--hl-fg)]">{`Problems (${problems.length})`}</text>
    <box
      objectName="problems-trellis-status"
      class="flex flex-row items-center h-5 px-1.5 rounded border border-[var(--hl-border-subtle)] bg-[var(--hl-layer3muted)]">
      <text class="text-[10px] font-mono text-[var(--hl-muted)]">
        {trellisStatus.connected
          ? `Trellis: ${trellisStatus.profile}${trellisStatus.lane ? ` (${trellisStatus.lane})` : ''}${trellisStatus.transport && trellisStatus.transport !== 'manual' && trellisStatus.transport !== 'offline' ? ` · ${trellisStatus.transport}` : ''}`
          : 'Trellis: local'}
      </text>
    </box>
    <box class="flex-1"></box>
    {#if undoEntry}
      <button objectName="problems-undo" class={actionBtnClass} onclick={() => onUndo()}>
        <text>Undo last</text>
      </button>
    {/if}
    {#if trellisStatus.connected}
      <button objectName="problems-sync" class={actionBtnClass} onclick={() => onSync()}>
        <text>Sync</text>
      </button>
    {/if}
    <button objectName="problems-copy-prompt" class={actionBtnClass} onclick={handleCopyPrompt}>
      <text>{copied ? 'Copied' : 'Copy fix prompt'}</text>
    </button>
    {#if problems.length > 0}
      <button objectName="problems-clear" class={actionBtnClass} onclick={() => onClear()}>
        <text>Clear</text>
      </button>
    {/if}
    <button
      objectName="problems-close"
      aria-label="Close problems"
      class="flex items-center justify-center w-6 h-6 rounded hover:bg-[var(--hl-layer3hover)]"
      onclick={() => onClose()}>
      <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]"></icon>
    </button>
  </box>

  <box class="flex flex-col flex-1 min-h-0 overflow-y-auto p-2 gap-1.5">
    {#if problems.length === 0}
      <box objectName="problems-empty" class="flex flex-col items-center justify-center py-6 px-4 gap-1">
        <text class="text-[12px] font-medium text-[var(--hl-fg)]">No active problems</text>
        <text class="text-[11px] text-[var(--hl-muted)]">
          {trellisStatus.connected
            ? `Synced with ${trellisStatus.url}`
            : 'Settings, shortcuts, formulas, and stage snapshots are valid.'}
        </text>
      </box>
    {:else}
      {#each problems as p (p.id)}
        <box
          objectName={`problem-item-${p.id}`}
          class={`flex flex-col gap-1 p-2 rounded border ${
            p.severity === 'warning'
              ? 'border-[var(--hl-border-subtle)] bg-[var(--hl-layer3muted)]'
              : 'border-destructive/35 bg-destructive/12'
          }`}>
          <box class="flex flex-row items-center gap-2">
            <text
              class={`text-[10px] font-mono font-semibold uppercase ${
                p.severity === 'warning' ? 'text-[var(--hl-muted)]' : 'text-destructive'
              }`}>
              {p.severity}
            </text>
            <text class="text-[10px] font-mono text-[var(--hl-muted)] flex-1 truncate">
              {`${p.source}/${p.code}${p.entityId ? ` · ${p.entityId}` : ''}${p.path ? ` · ${p.path}` : ''}`}
            </text>
            <button
              objectName={`problem-dismiss-${p.id}`}
              aria-label="Dismiss problem"
              class="flex items-center justify-center w-5 h-5 rounded hover:bg-[var(--hl-layer3hover)]"
              onclick={() => onDismiss(p.id)}>
              <icon name="x" class="w-2.5 h-2.5 text-[var(--hl-muted)]"></icon>
            </button>
          </box>
          <text class="text-[11px] text-[var(--hl-fg)]">{p.message}</text>
          {#if p.fixHint}
            <text class="text-[10px] text-[var(--hl-muted)]">{p.fixHint}</text>
          {/if}
        </box>
      {/each}
    {/if}
  </box>
</box>
