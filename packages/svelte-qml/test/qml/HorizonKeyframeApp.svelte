<script>
  import { entries } from '../../dist/horizon-keyframe-data.js'
  import HorizonKeyframeStage from './HorizonKeyframeStage.svelte'

  const items = []
  let top = 0
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    items.push({ ...entry, top })
    top += entry.fixture.viewport.h + 20
  }
  const totalH = top
</script>

<box class="relative" width={1440} height={totalH}>
  {#each items as item (item.name)}
    <box
      class="absolute"
      x={0}
      y={item.top}
      width={item.fixture.viewport.w}
      height={item.fixture.viewport.h}>
      <HorizonKeyframeStage data={item} targetMs={item.targetMs} />
    </box>
  {/each}
</box>
