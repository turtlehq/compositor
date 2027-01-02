<script>
  import Part from '../Part.svelte'
  import TurtleLoader from '../TurtleLoader.svelte'
  import {
    Root as CodeBlockRoot,
    Header as CodeBlockHeader,
    Content as CodeBlockContent
  } from '../code-block/index.js'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    text = '',
    stream = 'stdout',
    lang = 'text',
    title = undefined,
    streaming = false,
    wrap = true,
    showCopy = false,
    placeholder = 'Waiting for output…',
    class: className = '',
    ...rest
  } = $props()

  let isError = $derived(stream === 'stderr')
  let label = $derived(title ?? (isError ? 'stderr' : 'stdout'))
  let empty = $derived(!text)
</script>

<Part
  bind:ref
  data-slot="trace-output"
  data-stream={stream}
  base="flex w-full min-w-0 flex-col"
  class={className}
  {...rest}>
  <CodeBlockRoot size="sm" class={cn('w-full', isError && 'border-destructive/40')}>
    <CodeBlockHeader class="gap-2 py-1 pl-3 pr-2">
      <text class="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">{label}</text>
      {#if streaming}
        <box class="flex shrink-0 flex-row items-center gap-1">
          <TurtleLoader class="size-3 shrink-0" label="Streaming output" />
          <text class="text-xs text-muted-foreground">Streaming</text>
        </box>
      {/if}
    </CodeBlockHeader>
    <CodeBlockContent
      code={empty ? placeholder : text}
      {lang}
      {wrap}
      error={isError && !empty}
      {showCopy} />
  </CodeBlockRoot>
</Part>
