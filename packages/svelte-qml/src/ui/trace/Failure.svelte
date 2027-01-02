<script>
  import Part from '../Part.svelte'
  import CodeBlockRoot from '../code-block/Root.svelte'
  import CodeBlockContent from '../code-block/Content.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    title = 'Error',
    message = '',
    detail = '',
    code = undefined,
    showCopy = false,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()
</script>

<Part
  bind:ref
  data-slot="trace-failure"
  base="flex w-full min-w-0 flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2.5"
  class={className}
  {...rest}>
  <box class="flex w-full min-w-0 flex-row items-center gap-2">
    <icon name="alert-triangle" class="size-4 shrink-0 text-destructive" />
    <text class="min-w-0 flex-1 text-sm font-medium text-foreground">{title}</text>
    {#if code != undefined}
      <text class="shrink-0 text-xs tabular-nums text-muted-foreground">exit {code}</text>
    {/if}
  </box>
  {#if message}
    <text class="text-xs leading-relaxed text-muted-foreground">{message}</text>
  {/if}
  {#if detail}
    <CodeBlockRoot size="sm" class="w-full">
      <CodeBlockContent code={detail} lang="text" wrap error showCopy={showCopy} />
    </CodeBlockRoot>
  {/if}
  {@render children?.()}
</Part>
