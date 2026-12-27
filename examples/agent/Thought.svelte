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
    class="h-9 self-start justify-start px-1 hover:bg-[#dcdfd5]"
    aria-label={open ? 'Hide thinking' : 'Show thinking'}
    onclick={() => (opened = !open)}>
    <icon name={open ? 'chevron-down' : 'chevron-right'} class="size-4 text-[#5b6357]" />
    <text class="text-sm font-normal text-[#5b6357]">{live ? 'Thinking' : 'Thought it through'}</text>
  </Button>
  {#if open}
    <text class="text-sm leading-relaxed text-[#5b6357]">{live && opened == null ? tail(plain(text), 220) : plain(text)}</text>
  {/if}
</box>
