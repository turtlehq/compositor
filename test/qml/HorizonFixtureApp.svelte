<script>
  import Stage from '../../examples/horizon/Stage.svelte'
  import { HL } from '../../examples/horizon/tokens.js'
  import { fixture, viewTitles, viewIcons, viewValues } from '../../dist/horizon-fixture-data.js'

  let config = $state(fixture.layout)
  const vw = fixture.viewport.w
  const vh = fixture.viewport.h
</script>

<!-- Minimal workspace-card host for contract fixtures (solid material, no app chrome). -->
<box objectName="fixture-root" class="relative" width={vw} height={vh}>
  <box
    class={`absolute rounded-[16px] border border-[#5e5854]/45 bg-[${HL.layer1}] overflow-hidden`}
    x={0}
    y={0}
    width={vw}
    height={vh} />
  <box class="absolute flex flex-col" x={1} y={1} width={vw - 2} height={vh - 2}>
    <Stage
      bind:config
      motion={fixture.motion?.preset ?? 'full'}
      material={fixture.material?.mode ?? 'solid'}
      rim={fixture.material?.rim ?? 'hairline'}
      collapseInactiveTabs={false}
      {viewTitles}
      {viewIcons}
      {viewValues} />
  </box>
</box>
