<script>
  import Stage from '../../examples/horizon/Stage.svelte'
  import { HL } from '../../examples/horizon/tokens.js'

  let { data } = $props()
  let config = $state(data.fixture.layout)
  const vw = data.fixture.viewport.w
  const vh = data.fixture.viewport.h
</script>

<!-- Minimal workspace-card host for one contract fixture (solid material, no app chrome).
     tabBarHeight stays pinned to the contract's 28px LAYOUT_TOKENS.tabH even though the
     app default is 24px, so the golden geometry keeps its reference numbers. -->
<box objectName={`fixture-root-${data.fixture.fixture}`} class="relative" width={vw} height={vh}>
  <box
    class={`absolute rounded-[16px] border border-[#5e5854]/45 bg-[${HL.layer1}] overflow-hidden`}
    x={0}
    y={0}
    width={vw}
    height={vh} />
  <box class="absolute flex flex-col" x={1} y={1} width={vw - 2} height={vh - 2}>
    <Stage
      bind:config
      motion={data.fixture.motion?.preset ?? 'full'}
      material={data.fixture.material?.mode ?? 'solid'}
      rim={data.fixture.material?.rim ?? 'hairline'}
      collapseInactiveTabs={false}
      tabBarHeight={28}
      viewTitles={data.viewTitles}
      viewIcons={data.viewIcons} />
  </box>
</box>
