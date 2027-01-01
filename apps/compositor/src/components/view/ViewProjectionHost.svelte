<script>
  import { resolveViewProjection } from '../../model/view-projection.js'
  import ViewProse from './ViewProse.svelte'
  import ViewTerminal from './ViewTerminal.svelte'
  import ViewBrowser from './ViewBrowser.svelte'

  let { uri = '', icon = '' } = $props()

  const proj = $derived(resolveViewProjection(uri, { icon }))
</script>

<box
  objectName="view-projection-host"
  class="absolute inset-0 z-0 flex flex-col min-h-0 min-w-0 pt-10 pb-2 px-2 pointer-events-auto">
  {#if proj.kind === 'prose'}
    <ViewProse uri={proj.uri} />
  {:else if proj.kind === 'terminal'}
    <ViewTerminal uri={proj.uri} {icon} />
  {:else if proj.kind === 'browser'}
    <ViewBrowser uri={proj.uri} />
  {/if}
</box>