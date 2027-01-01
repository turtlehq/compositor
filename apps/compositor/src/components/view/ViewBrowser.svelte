<script>
  import { resolveViewProjection } from '../../model/view-projection.js'

  let { uri = '' } = $props()

  const proj = $derived(resolveViewProjection(uri, {}))
  const isWeb = typeof document !== 'undefined' && typeof globalThis.Qml === 'undefined'
</script>

{#if proj.kind === 'browser' && isWeb}
  <box objectName="view-browser" class="flex-1 min-h-0 w-full overflow-hidden rounded-sm border border-[var(--hl-border-subtle)]">
    <iframe title="Embedded browser" src={proj.uri} class="w-full h-full border-0 bg-[var(--hl-popover)]" />
  </box>
{:else if proj.kind === 'browser'}
  <box objectName="view-browser-qt-stub" class="flex flex-1 min-h-0 w-full items-center justify-center px-4 py-6">
    <text class="text-center text-xs text-[var(--hl-muted)]">
      Browser projection (Qt WebEngine follow-on){"\n"}{proj.uri}
    </text>
  </box>
{/if}