<script>
  // Module-level mount counter per viewId so every remount is observable in Qt tests.
  import { resolveViewProjection } from '../model/view-projection.js'
  import ViewProjectionHost from './view/ViewProjectionHost.svelte'

  const mountCounts = new Map()

  let {
    viewId,
    title,
    uri = '',
    icon = 'file',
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

  const proj = $derived(resolveViewProjection(uri, { icon }))
  const showHarness = $derived(proj.kind === 'harness')
</script>

<box
  class="relative flex flex-col w-full h-full overflow-hidden"
  objectName={`view-card-${viewId}`}>
  {#if onActivate}
    <box class="absolute inset-0 z-[1]" onpointerdown={onActivate} onpointerenter={onActivate} />
  {/if}

  {#if !showHarness}
    <ViewProjectionHost {uri} {icon} />
  {/if}

  {#if showHarness}
    <box
      class="absolute flex flex-col items-center justify-center gap-[2px] pointer-events-none"
      x={0}
      y={0}
      width={frameW}
      height={frameH}>
      <text class="text-[13px] font-medium text-[var(--hl-muted)]">{`${Math.round(labelW)} × ${Math.round(labelH)}`}</text>
      <text class="text-[11px] font-medium text-[var(--hl-muted)] opacity-80">{`depth ${depth}`}</text>
    </box>
  {/if}

  <box class="absolute left-3 right-3 top-3 z-10 flex flex-row items-center gap-2 min-w-0 pointer-events-none">
    <text class="text-xs font-semibold text-[var(--hl-fg)]" objectName={`view-title-${viewId}`}>{title}</text>
    <text class="text-[11px] text-[var(--hl-muted)]" objectName={`mount-${viewId}`}>{`m:${mounts}`}</text>
    {#if uri}
      <text class="text-[10px] font-mono text-[var(--hl-muted)] truncate min-w-0" objectName={`view-uri-${viewId}`}>{uri}</text>
    {/if}
  </box>
</box>