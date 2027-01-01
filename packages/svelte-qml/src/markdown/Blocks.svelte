<script>
  import Blocks from './Blocks.svelte'
  import Code from './Code.svelte'

  let { blocks, body } = $props()

  const HEADINGS = ['text-2xl font-bold', 'text-xl font-semibold', 'text-lg font-semibold', 'text-base font-semibold']
  // Markdown has no table without a header, so an empty one stands for none.
  const headed = (rows) => rows[0].some((cell) => cell.length > 0)
  const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' }
</script>

{#each blocks as block, i (i)}
  {#if block.type === 'paragraph'}
    <text class={[body, 'w-full']} runs={block.runs} />
  {:else if block.type === 'heading'}
    <text class={['w-full leading-snug text-foreground', HEADINGS[Math.min(block.level, 4) - 1], i > 0 && 'pt-2']} runs={block.runs} />
  {:else if block.type === 'code'}
    <Code lang={block.lang} text={block.text} />
  {:else if block.type === 'quote'}
    <box class="flex w-full min-w-0 flex-col gap-3 border-l-2 border-border pl-4">
      <Blocks blocks={block.blocks} {body} />
    </box>
  {:else if block.type === 'list'}
    <box class="flex w-full min-w-0 flex-col gap-1.5">
      {#each block.items as item, n (n)}
        <box class="flex w-full min-w-0 items-start gap-2">
          {#if item.checked === null}
            <text class={[body, 'min-w-5 shrink-0 text-right text-muted-foreground select-none']}>{block.start === null ? '•' : `${block.start + n}.`}</text>
          {:else}
            <box
              class={['mt-1 flex size-4 shrink-0 items-center justify-center rounded border', item.checked ? 'border-primary bg-primary' : 'border-muted-foreground']}
              role="checkbox"
              aria-checked={item.checked}>
              {#if item.checked}<icon name="check" class="size-3 text-primary-foreground" />{/if}
            </box>
          {/if}
          <box class="flex min-w-0 flex-1 flex-col gap-1.5">
            <Blocks blocks={item.blocks} {body} />
          </box>
        </box>
      {/each}
    </box>
  {:else if block.type === 'table'}
    <box class="flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-border">
      {#each block.rows as row, r (r)}
        {#if r > 0 || headed(block.rows)}
        <box class={['flex w-full', r === 0 ? 'bg-muted' : (r > 1 || headed(block.rows)) && 'border-t border-border']}>
          {#each row as cell, c (c)}
            <box class="flex min-w-0 flex-1 basis-0 px-3 py-1.5">
              <text class={['w-full text-sm text-foreground', ALIGN[block.align[c]], r === 0 && 'font-semibold']} runs={cell} />
            </box>
          {/each}
        </box>
        {/if}
      {/each}
    </box>
  {:else if block.type === 'rule'}
    <divider class="my-1 w-full bg-border" />
  {/if}
{/each}
