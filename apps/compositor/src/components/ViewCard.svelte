<script>
  // Module-level mount counter per viewId so every remount is observable in Qt tests.
  const mountCounts = new Map()

  let {
    viewId,
    title,
    uri = '',
    value = '',
    labelW = 0,
    labelH = 0,
    frameW = 0,
    frameH = 0,
    depth = 0,
    onActivate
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

  // A view host is transparent: the pane's L3 well shows through (mockup .view-host).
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
    <text class="text-[13px] font-medium text-[var(--hl-muted)]">{`${Math.round(labelW)} × ${Math.round(labelH)}`}</text>
    <text class="text-[11px] font-medium text-[var(--hl-muted)] opacity-80">{`depth ${depth}`}</text>
  </box>

  <!-- Harness chrome: view title + mount counter (split actions live in the ⋯ menu). -->
  <box class="absolute left-3 right-3 top-3 z-10 flex flex-row items-center gap-2 min-w-0">
    <text class="text-xs font-semibold text-[var(--hl-fg)]" objectName={`view-title-${viewId}`}>{title}</text>
    <text class="text-[11px] text-[var(--hl-muted)]" objectName={`mount-${viewId}`}>{`m:${mounts}`}</text>
    {#if uri}
      <text class="text-[10px] font-mono text-[var(--hl-muted)] truncate min-w-0" objectName={`view-uri-${viewId}`}>{uri}</text>
    {/if}
  </box>
</box>
