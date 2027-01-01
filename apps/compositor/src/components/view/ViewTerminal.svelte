<script>
  import { terminalFixtureLines, resolveViewProjection } from '../../model/view-projection.js'

  let { uri = '', icon = '' } = $props()

  const proj = $derived(resolveViewProjection(uri, { icon }))
  const lines = $derived(
    proj.kind === 'terminal' ? terminalFixtureLines(proj.uri || 'terminal://local') : []
  )
</script>

<scroll
  objectName="view-terminal"
  class="flex-1 min-h-0 w-full overflow-y-auto bg-[var(--hl-well-bg,var(--hl-layer3muted))] px-3 py-2 font-mono">
  {#each lines as line, i (i)}
    <text class="block text-[11px] leading-relaxed text-[var(--hl-fg)]">{line}</text>
  {/each}
</scroll>