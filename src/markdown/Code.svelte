<script>
  import { copyText } from '#platform'
  import { highlightCode } from './highlight.js'

  let { lang, text } = $props()
  let copied = $state(false)
  let timer
  let runs = $derived(highlightCode(text, lang))

  function copy() {
    copyText(text)
    copied = true
    clearTimeout(timer)
    timer = setTimeout(() => (copied = false), 1500)
  }
  $effect(() => () => clearTimeout(timer))
</script>

<box class="flex w-full min-w-0 flex-col rounded-lg bg-muted">
  <box class="flex items-center justify-between py-1 pl-3 pr-1">
    <text class="text-xs text-muted-foreground select-none">{lang || 'text'}</text>
    <button class="flex h-7 items-center gap-1.5 rounded-md px-2 hover:bg-foreground/10" aria-label="Copy code" onclick={copy}>
      <icon name={copied ? 'check' : 'copy'} class="size-3.5 text-muted-foreground" />
      <text class="text-xs text-muted-foreground">{copied ? 'Copied' : 'Copy'}</text>
    </button>
  </box>
  <box class="w-full overflow-x-auto px-3 pb-3">
    {#if runs}
      <text class="font-mono text-sm leading-relaxed whitespace-pre text-foreground" {runs} />
    {:else}
      <text class="font-mono text-sm leading-relaxed whitespace-pre text-foreground">{text}</text>
    {/if}
  </box>
</box>
