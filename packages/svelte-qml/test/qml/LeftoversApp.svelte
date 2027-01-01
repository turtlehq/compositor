<script>
  // Pagination, PIN input, Rating group, Scroll area and Toolbar, without a look.
  // tst_leftovers.qml and e2e/leftovers.spec.ts both press the same things on it.
  import { Pagination, PinInput, RatingGroup, REGEXP_ONLY_DIGITS, ScrollArea, Toolbar } from '../../src/bits/index.js'

  let page = $state(1)
  let pin = $state('')
  let done = $state('')
  let code = $state('')
  let rating = $state(0)
  let half = $state(2.5)
  let marks = $state(['bold'])
  let align = $state('left')
  let presses = $state(0)
  let locked = $state(false)

  let state = $derived(
    [`page=${page}`, `pin=${pin}`, `done=${done}`, `code=${code}`, `rating=${rating}`, `half=${half}`, `marks=${marks.join('+')}`, `align=${align}`, `presses=${presses}`].join(' '),
  )
</script>

{#snippet area(type, size)}
  <ScrollArea.Root {type} scrollHideDelay={200} objectName={type} class={`${size} border border-border`}>
    <ScrollArea.Viewport objectName={`${type}-view`}>
      <box class="flex flex-col">
        {#each Array.from({ length: 12 }, (_, i) => i) as i (i)}
          <text objectName={`${type}-row-${i}`} class="text-foreground text-xs h-6">{`Row ${i}`}</text>
        {/each}
      </box>
    </ScrollArea.Viewport>
    <ScrollArea.Scrollbar orientation="vertical" objectName={`${type}-bar`} class="w-3 p-0.5 bg-muted">
      <ScrollArea.Thumb objectName={`${type}-thumb`} class="bg-foreground" />
    </ScrollArea.Scrollbar>
  </ScrollArea.Root>
{/snippet}

{#snippet key(text)}<text class="text-foreground text-xs">{text}</text>{/snippet}

<box class="flex flex-col gap-2 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>

  <Pagination.Root bind:page count={100} perPage={10} class="flex gap-1">
    {#snippet children({ pages })}
      <Pagination.PrevButton objectName="prev" class="flex px-1">{@render key('Prev')}</Pagination.PrevButton>
      {#each pages as item (item.key)}
        {#if item.type === 'page'}
          <Pagination.Page page={item} objectName={`page-${item.value}`} class="flex px-1">{@render key(String(item.value))}</Pagination.Page>
        {:else}
          <text objectName="ellipsis" class="text-foreground text-xs">…</text>
        {/if}
      {/each}
      <Pagination.NextButton objectName="next" class="flex px-1">{@render key('Next')}</Pagination.NextButton>
    {/snippet}
  </Pagination.Root>

  <PinInput.Root
    bind:value={code}
    maxlength={6}
    pattern={REGEXP_ONLY_DIGITS}
    pasteTransformer={(text) => text.replace(/-/g, '')}
    objectName="code"
    class="flex gap-1 h-6 w-40">
    {#snippet children({ cells })}
      {#each cells as cell, i (i)}
        <PinInput.Cell {cell} class="flex size-6 items-center justify-center border border-input">{@render key(cell.char ?? '')}</PinInput.Cell>
      {/each}
    {/snippet}
  </PinInput.Root>

  <PinInput.Root bind:value={pin} maxlength={4} pattern={REGEXP_ONLY_DIGITS} onComplete={(value) => (done = value)} objectName="pin" class="flex gap-1 h-8 w-40">
    {#snippet children({ cells })}
      {#each cells as cell, i (i)}
        <PinInput.Cell {cell} objectName={`cell-${i}`} class="flex size-8 items-center justify-center border border-input data-[active]:bg-primary">
          {@render key(cell.char ?? '')}
        </PinInput.Cell>
      {/each}
    {/snippet}
  </PinInput.Root>

  <RatingGroup.Root bind:value={rating} max={5} objectName="rating" class="flex gap-1">
    {#snippet children({ items })}
      {#each items as item (item.index)}
        <RatingGroup.Item index={item.index} objectName={`star-${item.index}`} class="flex size-6 items-center justify-center">
          {@render key(item.state === 'inactive' ? '☆' : '★')}
        </RatingGroup.Item>
      {/each}
    {/snippet}
  </RatingGroup.Root>

  <RatingGroup.Root bind:value={half} allowHalf objectName="half" class="flex gap-1">
    {#snippet children({ items })}
      {#each items as item (item.index)}
        <RatingGroup.Item index={item.index} objectName={`half-${item.index}`} class="flex size-6 items-center justify-center">
          {@render key({ active: '★', partial: '⯪', inactive: '☆' }[item.state])}
        </RatingGroup.Item>
      {/each}
    {/snippet}
  </RatingGroup.Root>

  <Toolbar.Root objectName="toolbar" class="flex gap-1">
    <Toolbar.Button objectName="undo" disabled={locked} class="flex px-1" onclick={() => (locked = true)}>{@render key('Undo')}</Toolbar.Button>
    <Toolbar.Group type="multiple" bind:value={marks} class="flex gap-1">
      <Toolbar.GroupItem value="bold" objectName="bold" class="flex px-1">{@render key('B')}</Toolbar.GroupItem>
      <Toolbar.GroupItem value="italic" objectName="italic" class="flex px-1">{@render key('I')}</Toolbar.GroupItem>
    </Toolbar.Group>
    <Toolbar.Group type="single" bind:value={align} class="flex gap-1">
      <Toolbar.GroupItem value="left" objectName="left" class="flex px-1">{@render key('L')}</Toolbar.GroupItem>
      <Toolbar.GroupItem value="right" objectName="right" class="flex px-1">{@render key('R')}</Toolbar.GroupItem>
    </Toolbar.Group>
    <Toolbar.Button objectName="ask" class="flex px-1" onclick={() => presses++}>{@render key('Ask')}</Toolbar.Button>
  </Toolbar.Root>

  <box class="flex gap-2">
    {@render area('always', 'h-16 w-40')}
    {@render area('hover', 'h-16 w-40')}
    {@render area('scroll', 'h-16 w-40')}
    <ScrollArea.Root type="auto" objectName="both" class="h-16 w-40 border border-border">
      <ScrollArea.Viewport objectName="both-view">
        <box objectName="big" class="h-40 w-80 bg-muted" />
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar orientation="vertical" objectName="both-y" class="w-2 bg-muted"><ScrollArea.Thumb objectName="both-thumb-y" class="bg-foreground" /></ScrollArea.Scrollbar>
      <ScrollArea.Scrollbar orientation="horizontal" objectName="both-x" class="h-2 bg-muted"><ScrollArea.Thumb objectName="both-thumb-x" class="bg-foreground" /></ScrollArea.Scrollbar>
      <ScrollArea.Corner objectName="corner" />
    </ScrollArea.Root>
  </box>
</box>
