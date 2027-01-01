<script>
  import { Button } from '../../src/ui/index.js'
  import { plain, tail } from './plain.js'

  let { text, live } = $props()
  let opened = $state(null)
  // Open while thinking, folded after, unless the reader chose.
  let open = $derived(opened ?? live)
</script>

<box class="flex flex-col gap-1">
  <Button
    variant="ghost"
    size="sm"
    class="h-8 self-start justify-start px-1.5 motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.97]"
    aria-label={open ? 'Hide thinking' : 'Show thinking'}
    onclick={() => (opened = !open)}>
    <icon name={open ? 'chevron-down' : 'chevron-right'} class="size-3.5 text-muted-foreground" />
    <text class="text-xs font-normal text-muted-foreground">{live ? 'Thinking' : 'Thought it through'}</text>
  </Button>
  {#if open}
    <text class="pl-2 text-xs leading-relaxed text-muted-foreground motion-safe:transition-opacity motion-safe:duration-150">{live && opened == null ? tail(plain(text), 220) : plain(text)}</text>
  {/if}
</box>
