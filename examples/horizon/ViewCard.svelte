<script>
  import { PRESS_ICON_MOTION } from '../../src/bits/mount-motion.js'
  import { Input } from '../../src/ui/index.js'
  import { HL_GLASS } from './tokens.js'

  // Module-level mount counter per viewId so every remount is observable in Qt tests.
  const mountCounts = new Map()

  let {
    viewId,
    title,
    value = '',
    labelW = 0,
    labelH = 0,
    frameW = 0,
    frameH = 0,
    depth = 0,
    material = 'glass',
    onValueChange,
    onActivate,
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

  // A view host is transparent: the pane's L3 well shows through (mockup .view-host).
  const isGlass = $derived(material === 'glass')
  const iconBtn = $derived(
    isGlass
      ? `flex items-center justify-center w-6 h-6 rounded border border-transparent hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
      : 'flex items-center justify-center w-6 h-6 rounded border border-transparent hover:bg-[#3c3937] hover:border-[#5e5854]/65'
  )
  const inputLook = $derived(
    isGlass
      ? `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]`
      : 'bg-[#2e2b2a] border-[#5e5854]/35'
  )
</script>

<box
  class="relative flex flex-col w-full h-full overflow-hidden"
  objectName={`view-card-${viewId}`}>
  <!-- Nested views sit in the outer stage view layer; this catcher forwards hover/click
       to their owning group pane without blocking inner controls. -->
  {#if onActivate}
    <box class="absolute inset-0" onpointerdown={onActivate} onpointerenter={onActivate} />
  {/if}
  <!-- Centered pane-size label (mockup .view-size). Positioned explicitly: anchors.fill
       children are skipped by the flex layout engine, so they would never center. -->
  <box
    class="absolute flex flex-col items-center justify-center gap-[2px] pointer-events-none"
    x={0}
    y={0}
    width={frameW}
    height={frameH}>
    <text class="text-[13px] font-medium text-[#9a918a]">{`${Math.round(labelW)} × ${Math.round(labelH)}`}</text>
    <text class="text-[11px] font-medium text-[#9a918a] opacity-80">{`depth ${depth}`}</text>
  </box>

  <!-- Harness chrome: view title + mount counter + split triggers -->
  <box class="absolute left-3 right-3 top-3 z-10 flex flex-row items-center justify-between gap-2 min-w-0">
    <box class="flex flex-row items-center gap-2 min-w-0">
      <text class="text-xs font-semibold text-[#ece7e2]" objectName={`view-title-${viewId}`}>{title}</text>
      <text class="text-[11px] text-[#9a918a]" objectName={`mount-${viewId}`}>{`m:${mounts}`}</text>
    </box>
    <box class="flex flex-row items-center gap-1 shrink-0">
      <button
        class={`${iconBtn} ${PRESS_ICON_MOTION}`}
        objectName={`split-h-${viewId}`}
        onclick={() => onSplitH?.()}><text class="text-[11px] font-medium text-[#9a918a]">H</text></button>
      <button
        class={`${iconBtn} ${PRESS_ICON_MOTION}`}
        objectName={`split-v-${viewId}`}
        onclick={() => onSplitV?.()}><text class="text-[11px] font-medium text-[#9a918a]">V</text></button>
    </box>
  </box>

  <box class="absolute left-3 right-3 bottom-3 z-10 flex flex-row items-center gap-2 min-w-0">
    <Input
      objectName={`input-${viewId}`}
      placeholder={`Type in ${title}...`}
      bind:value={draft}
      oninput={handleInput}
      class={`h-7 w-48 text-xs rounded text-[#ece7e2] placeholder-[#9a918a] ${inputLook}`} />
    <text class="text-[11px] text-[#9a918a]" objectName={`echo-${viewId}`}>{draft || 'empty'}</text>
  </box>
</box>
