<script>
  import { Markdown } from '@turtle/svelte-qml/markdown/index.js'
  import { httpRequest } from '#platform'
  import { proseFixtureMarkdown, resolveViewProjection } from '../../model/view-projection.js'

  let { uri = '', class: className = '' } = $props()

  let body = $state('')
  let err = $state('')

  const proj = $derived(resolveViewProjection(uri, {}))

  $effect(() => {
    const target = proj.uri
    err = ''
    body = ''
    if (!target || proj.kind !== 'prose') return

    const fixture = proseFixtureMarkdown(target)
    if (fixture) {
      body = fixture
      return
    }

    const path = proj.fetchPath
    if (path && typeof fetch !== 'undefined') {
      void httpRequest({ url: path, method: 'GET' })
        .then((res) => {
          if (res && res.ok && typeof res.text === 'string') body = res.text
          else err = 'Could not load document'
        })
        .catch(() => {
          err = 'Could not load document'
        })
      return
    }

    err = 'No prose fixture for this URI'
  })
</script>

<scroll objectName="view-prose" class={`flex-1 min-h-0 w-full overflow-y-auto px-3 py-3 ${className}`}>
  {#if err}
    <text class="text-xs text-[var(--hl-muted)]">{err}</text>
  {:else if body}
    <Markdown text={body} class="text-sm leading-relaxed text-[var(--hl-fg)]" />
  {/if}
</scroll>