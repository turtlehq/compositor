<script>
  import { fixtures } from '../../dist/horizon-fixture-data.js'
  import HorizonFixtureStage from './HorizonFixtureStage.svelte'

  const items = []
  let top = 0
  for (let i = 0; i < fixtures.length; i++) {
    const data = fixtures[i]
    items.push({ data, top, key: data.fixture.fixture })
    top += data.fixture.viewport.h + 20
  }
  const totalH = top
</script>

<!-- All contract fixtures mounted offscreen in one app so parity runs build once. -->
<box class="relative" width={1440} height={totalH}>
  {#each items as item (item.key)}
    <box
      class="absolute"
      x={0}
      y={item.top}
      width={item.data.fixture.viewport.w}
      height={item.data.fixture.viewport.h}>
      <HorizonFixtureStage data={item.data} />
    </box>
  {/each}
</box>
