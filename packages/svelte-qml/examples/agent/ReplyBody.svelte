<script>
  import { Markdown } from '../../src/markdown/index.js'
  import { CodeBlock } from '../../src/ui/index.js'
  import { replySegments } from './reply-body.js'

  let { text, class: className = 'text-sm leading-relaxed text-foreground', breaks = true } = $props()
  let segments = $derived(replySegments(text))
</script>

<box class="flex w-full min-w-0 flex-col gap-3">
  {#each segments as segment, i (i)}
    {#if segment.type === 'code'}
      <CodeBlock.Root size="sm" class="w-full" objectName="agent-code-block">
        <CodeBlock.Content code={segment.code} lang={segment.lang} wrap />
      </CodeBlock.Root>
    {:else}
      <Markdown text={segment.text} {breaks} class={className} />
    {/if}
  {/each}
</box>