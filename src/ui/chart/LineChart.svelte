<script>
  import { cn } from '../cn.js'
  import { chartContext } from './context.js'

  let {
    data = [],
    xKey = 'label',
    series = [],
    width = 320,
    height = 140,
    fillArea = false,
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

  function pointsOf(key) {
    const pad = 8
    const usableW = Math.max(1, width - pad * 2)
    const usableH = Math.max(1, height - pad * 2)
    const n = data.length
    return data.map((row, i) => {
      const x = n <= 1 ? width / 2 : pad + (i / (n - 1)) * usableW
      const y = height - pad - (Math.max(0, Number(row?.[key] ?? 0)) / maxVal) * usableH
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) }
    })
  }

  function linePath(pts) {
    if (pts.length === 0) return ''
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  }

  function areaPath(pts) {
    if (pts.length < 2) return ''
    const baseY = height - 8
    return `${linePath(pts)} L ${pts[pts.length - 1].x} ${baseY} L ${pts[0].x} ${baseY} Z`
  }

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
    class="relative w-full border-b border-border"
    {height}
    onpointerleave={() => chart?.setHovered(null)}>
    {#each series as s, si (s.key)}
      {@const pts = pointsOf(s.key)}
      {@const color = s.color ?? chart?.colorOf(s.key, si) ?? '#2563eb'}
      {#if fillArea}
        <svg viewBox={`0 0 ${width} ${height}`} class="absolute inset-0 w-full h-full opacity-20">
          <path d={areaPath(pts)} fill={color} stroke="none" />
        </svg>
      {/if}
      <svg viewBox={`0 0 ${width} ${height}`} class="absolute inset-0 w-full h-full">
        <path
          d={linePath(pts)}
          fill="none"
          stroke={color}
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round" />
      </svg>
    {/each}

    <box class="absolute inset-0 flex flex-row w-full h-full">
      {#each data as row, ri (row?.[xKey] ?? ri)}
        <box class="flex-1 h-full" onpointerenter={() => hoverRow(row)} />
      {/each}
    </box>
  </box>

  <box class="flex justify-between w-full px-1">
    {#each data as row, ri (row?.[xKey] ?? ri)}
      <text class="text-xs text-muted-foreground">{String(row?.[xKey] ?? '')}</text>
    {/each}
  </box>
</box>

