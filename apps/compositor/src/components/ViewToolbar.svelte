<script>
  // App-owned pane chrome strip directly under a pane's tab strip (ADR 0048).
  // The app supplies the descriptors; Stage/GroupContent own the slot, animated
  // presence height, and per-pane sidebar open state.
  import { blur, focus } from '#platform'
  import { HL, HL_GLASS } from '../theme/palette.js'
  import { bindRefAttach } from '@turtle/svelte-qml/bits/bind-ref.js'
  import EntityPopup from '@turtle/svelte-qml/ui/entity/EntityPopup.svelte'
  import { stepSelectionIndex } from '@turtle/svelte-qml/ui/entity/mention-helpers.js'

  let {
    objectName = '',
    x = 0,
    y = 0,
    width = 0,
    height = 28,
    progress = 1,
    toolbar = null,
    leftSidebar = null,
    rightSidebar = null,
    leftOpen = false,
    rightOpen = false,
    material = 'glass',
    resolveEntities = null,
    onOpenEntity = null,
    onAction,
    onNavigate,
    onToggleSidebar,
  } = $props()

  const isGlass = $derived(material === 'glass')
  const hasToggles = $derived(Boolean(leftSidebar || rightSidebar))
  const visible = $derived(Boolean((toolbar || hasToggles) && height > 0.5))
  const toggleOn = `${isGlass ? `bg-[${HL_GLASS.layer3hover}] border-[${HL_GLASS.borderHover}]` : 'bg-[var(--hl-layer3hover)] border-[var(--hl-frame)]/65'}`

  let draft = $state('')
  let fieldFocused = $state(false)
  let dismissed = $state(false)
  let selectedIndex = $state(0)
  let fieldRef = $state(null)
  const attachFieldRef = bindRefAttach(
    () => fieldRef,
    (v) => (fieldRef = v),
  )

  const suggestItems = $derived.by(() => {
    if (!fieldFocused || dismissed || typeof resolveEntities !== 'function') return []
    const q = String(draft ?? '').trim()
    if (!q) return []
    const res = resolveEntities(q, { surface: 'location-bar', limit: 8 })
    if (Array.isArray(res)) return res
    if (res && Array.isArray(res.items)) return res.items
    return []
  })

  $effect(() => {
    const text = toolbar?.field?.text ?? ''
    if (!fieldFocused) draft = text
  })

  $effect(() => {
    void draft
    void suggestItems.length
    if (selectedIndex >= suggestItems.length) selectedIndex = 0
  })

  function pickSuggestion(ref, action = 'open') {
    if (!ref) return
    dismissed = true
    selectedIndex = 0
    onOpenEntity?.(ref, { action })
    blur(fieldRef)
  }

  function commitField() {
    const next = draft
    if (next.trim()) onNavigate?.(next)
  }

  function cancelField() {
    draft = toolbar?.field?.text ?? ''
    dismissed = true
    blur(fieldRef)
  }
</script>

{#if visible}
  <box
    {objectName}
    role="toolbar"
    aria-label={toolbar?.label ?? 'View toolbar'}
    x={x}
    y={y - Math.round((1 - Math.max(0, Math.min(1, progress))) * 4)}
    width={Math.max(0, width)}
    height={height}
    style:opacity={Math.max(0, Math.min(1, progress))}
    class={`absolute flex flex-row items-center gap-1 px-1.5 rounded border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.toolbarBg}]` : `border-[var(--hl-frame)]/35 bg-[${HL.toolbarBg}]`}`}>
    {#if leftSidebar}
      <button
        objectName={`${objectName}-sidebar-toggle-left`}
        aria-label={leftSidebar.label ? `Toggle ${leftSidebar.label}` : 'Toggle left sidebar'}
        aria-pressed={leftOpen}
        class={`flex items-center justify-center w-6 h-6 shrink-0 rounded border ${leftOpen ? toggleOn : 'border-transparent'} ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}`}
        onclick={() => onToggleSidebar?.('left')}>
        <icon name={leftSidebar.icon ?? 'panel-left'} class={`w-3 h-3 ${leftOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
      </button>
    {/if}
    {#each toolbar?.controls ?? [] as ctrl (ctrl.id)}
      <button
        objectName={`${objectName}-control-${ctrl.id}`}
        aria-label={ctrl.label ?? ctrl.id}
        disabled={ctrl.disabled}
        class={`flex items-center justify-center w-6 h-6 shrink-0 rounded border border-transparent ${ctrl.disabled ? 'opacity-40' : isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}`}
        onclick={() => {
          if (ctrl.disabled) return
          onAction?.(ctrl.id)
        }}>
        <icon name={ctrl.icon ?? 'circle'} class="w-3 h-3 text-[var(--hl-muted)]" />
      </button>
    {/each}
    {#if toolbar?.field}
      <box
        objectName={`${objectName}-field`}
        class="flex flex-row items-center gap-1.5 flex-1 min-w-0 h-6 px-2 rounded bg-transparent"
        onclick={() => focus(fieldRef)}>
        {#if toolbar.field.icon}
          <icon name={toolbar.field.icon} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
        {/if}
        <input
          {@attach attachFieldRef}
          objectName={`${objectName}-text`}
          aria-label={toolbar.field.ariaLabel ?? 'Address'}
          class="flex-1 min-w-0 h-full bg-transparent text-[11px] leading-[16px] text-[var(--hl-fg)] outline-none"
          value={draft}
          oninput={(ev) => {
            draft = ev?.target?.value ?? draft
            dismissed = false
          }}
          onfocus={() => {
            fieldFocused = true
            dismissed = false
          }}
          onblur={() => { fieldFocused = false }}
          onkeydown={(ev) => {
            if (suggestItems.length > 0) {
              if (ev.key === 'ArrowDown') {
                ev.preventDefault?.()
                selectedIndex = stepSelectionIndex(selectedIndex, 1, suggestItems.length)
                return
              }
              if (ev.key === 'ArrowUp') {
                ev.preventDefault?.()
                selectedIndex = stepSelectionIndex(selectedIndex, -1, suggestItems.length)
                return
              }
              if (ev.key === 'Enter') {
                ev.preventDefault?.()
                pickSuggestion(suggestItems[selectedIndex] ?? suggestItems[0], ev.shiftKey ? 'split' : 'open')
                return
              }
            }
            if (ev.key === 'Enter') {
              ev.preventDefault?.()
              commitField()
            } else if (ev.key === 'Escape') {
              ev.preventDefault?.()
              cancelField()
            }
          }} />
      </box>
      <EntityPopup
        open={fieldFocused && !dismissed && suggestItems.length > 0}
        anchorEl={fieldRef}
        items={suggestItems}
        {selectedIndex}
        side="bottom"
        align="start"
        objectName={`${objectName}-popup`}
        ariaLabel="Location suggestions"
        onHoverIndex={(i) => { selectedIndex = i }}
        onSelect={(ref) => pickSuggestion(ref, 'open')} />
    {:else}
      <box class="flex-1 min-w-0 h-6" />
    {/if}
    {#if toolbar?.status}
      <text
        objectName={`${objectName}-status`}
        class="text-[11px] leading-[16px] shrink-0 px-1 text-[var(--hl-muted)]">{toolbar.status}</text>
    {/if}
    {#if rightSidebar}
      <button
        objectName={`${objectName}-sidebar-toggle-right`}
        aria-label={rightSidebar.label ? `Toggle ${rightSidebar.label}` : 'Toggle right sidebar'}
        aria-pressed={rightOpen}
        class={`flex items-center justify-center w-6 h-6 shrink-0 rounded border ${rightOpen ? toggleOn : 'border-transparent'} ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}`}
        onclick={() => onToggleSidebar?.('right')}>
        <icon name={rightSidebar.icon ?? 'panel-right'} class={`w-3 h-3 ${rightOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
      </button>
    {/if}
  </box>
{/if}
