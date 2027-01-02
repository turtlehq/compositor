<script>
  import { cn } from '../cn.js'
  import { chartContext } from './context.js'

  let {
    data = [],
    xKey = 'label',
    series = [],
    height = 140,
    class: className = '',
    ...rest
  } = $props()

  const chart = chartContext.find()

  let maxVal = $derived.by(() => {
    let max = 0
    for (const row of data) {
      for (const s of series) {
        const v = Number(row?.[s.key] ?? 0)
        if (v > max) max = v
      }
    }
    return max > 0 ? max : 1
  })

  function hoverRow(row) {
    if (!chart) return
    chart.setHovered({
      label: String(row?.[xKey] ?? ''),
      values: series.map((s, i) => ({
        key: s.key,
        label: s.label ?? chart.labelOf(s.key),
        color: s.color ?? chart.colorOf(s.key, i),
        value: row?.[s.key] ?? 0,
      })),
    })
  }
</script>

<box {...rest} class={cn('flex flex-col gap-2 w-full', className)}>
  <box
    class="flex items-end justify-around gap-2 w-full border-b border-border px-2"
    height={height}
    onpointerleave={() => chart?.setHovered(null)}>
    {#each data as row, ri (row?.[xKey] ?? ri)}
      <box
        class="flex flex-1 items-end justify-center gap-1 h-full"
        onpointerenter={() => hoverRow(row)}>
        {#each series as s, si (s.key)}
          {const val = $derived(Math.max(0, Number(row?.[s.key] ?? 0)))}
          {const barH = $derived(Math.max(2, Math.round((val / maxVal) * (height - 8))))}
          {const color = $derived(s.color ?? chart?.colorOf(s.key, si) ?? '#2563eb')}
          <box
            class={`flex-1 max-w-8 rounded-t-sm bg-[${color}]`}
            height={barH} />
        {/each}
      </box>
    {/each}
  </box>

  <box class="flex justify-around gap-2 w-full px-2">
    {#each data as row, ri (row?.[xKey] ?? ri)}
      <box class="flex flex-1 justify-center">
        <text class="text-xs text-muted-foreground">{String(row?.[xKey] ?? '')}</text>
      </box>
    {/each}
  </box>
</box>

