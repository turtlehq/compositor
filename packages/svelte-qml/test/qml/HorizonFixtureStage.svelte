<script>
  import Stage from '../../../../apps/compositor/src/components/Stage.svelte'
  import { HL } from '../../../../apps/compositor/src/theme/tokens.js'
  import { cloneConfig, resolveFixtureMotion } from '@turtle.tech/compositor'

  let { data } = $props()
  let config = $state(cloneConfig(data.fixture.layout))
  const vw = data.fixture.viewport.w
  const vh = data.fixture.viewport.h
  const resolvedMotion = resolveFixtureMotion(
    data.fixture.motion ?? {
      preset: 'full',
      reflowMode: 'clip',
      easing: 'expo',
      springResponse: 0.3,
      springDamping: 1.0,
      tabEasing: 'snappy',
      tabDurMs: 170,
    },
  )
  const CURVE_BY_FIXTURE = {
    snappy: 'snappy',
    expo: 'outExpo',
    layout: 'outExpo',
    quint: 'easeOutQuint',
    inout: 'easeInOutCubic',
    back: 'softEaseOut',
  }
  const tabCurve = CURVE_BY_FIXTURE[resolvedMotion.tabEasing] ?? 'snappy'
  const motionOptions = {
    tabGeometryMs: resolvedMotion.tabDurMs,
    tabCurve,
    slideCurve: tabCurve,
  }
</script>

<!-- Minimal workspace-card host for one contract fixture (solid material, no app chrome).
     tabBarHeight stays pinned to the contract's 28px LAYOUT_TOKENS.tabH so the golden
     geometry keeps its reference numbers. -->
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
      motion={resolvedMotion.preset}
      {motionOptions}
      material={data.fixture.material?.mode ?? 'solid'}
      rim={data.fixture.material?.rim ?? 'hairline'}
      collapseInactiveTabs={false}
      tabBarHeight={28}
      viewTitles={data.viewTitles}
      viewIcons={data.viewIcons} />
  </box>
</box>
