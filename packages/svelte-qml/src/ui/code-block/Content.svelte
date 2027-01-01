<script>
  import { copyText } from '#platform'
  import { highlightCode } from '../../markdown/highlight.js'
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'
  import Button from '../Button.svelte'

  let {
    ref = $bindable(null),
    code = '',
    lang = '',
    wrap = false,
    error = false,
    showCopy = true,
    class: className = '',
    ...rest
  } = $props()

  let copied = $state(false)
  let timer
  let runs = $derived(highlightCode(code, lang))
  let label = $derived(lang || 'text')

  function copy() {
    if (!code) return
    copyText(code)
    copied = true
    clearTimeout(timer)
    timer = setTimeout(() => (copied = false), 1500)
  }

  $effect(() => () => clearTimeout(timer))
</script>

<Part
  bind:ref
  data-slot="code-block-content"
  base={cn('flex flex-col w-full min-w-0', error && 'text-destructive')}
  class={className}
  {...rest}>
  {#if showCopy}
    <box class="flex flex-row items-center justify-between gap-2 py-1 pl-3 pr-1">
      <text class="text-xs text-muted-foreground select-none">{label}</text>
      <Button variant="ghost" size="sm" class="h-7 gap-1.5 px-2" aria-label="Copy code" onclick={copy}>
        <icon name={copied ? 'check' : 'copy'} class="size-3.5 text-muted-foreground" />
        <text class="text-xs text-muted-foreground">{copied ? 'Copied' : 'Copy'}</text>
      </Button>
    </box>
  {/if}
  <box class={cn('w-full overflow-x-auto px-3 pb-3', wrap ? 'overflow-y-auto max-h-64' : '')}>
    {#if runs}
      <text
        class={cn(
          'font-mono text-sm leading-relaxed whitespace-pre text-foreground',
          wrap && 'whitespace-pre-wrap break-words',
        )}
        {runs} />
    {:else}
      <text
        class={cn(
          'font-mono text-sm leading-relaxed whitespace-pre text-foreground',
          wrap && 'whitespace-pre-wrap break-words',
        )}>{code}</text>
    {/if}
  </box>
</Part>