<script>
  import { focus } from '#platform'
  import { cn } from '../cn.js'
  import { chartContext } from './context.js'

  let {
    data = [],
    xKey = 'label',
    series = [],
    width = 320,
    height = 140,
    fillArea = false,
    maxTicks = 7,
    'aria-label': ariaLabel = undefined,
    class: className = '',
    ...rest
  } = $props()

  const chart = chartContext.find()
  let focusIdx = $state(0)
  const hitEls = []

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

  let summaryLabel = $derived.by(() => {
    if (ariaLabel) return ariaLabel
    if (data.length === 0 || series.length === 0) return 'Empty chart'
    const first = String(data[0]?.[xKey] ?? '')
    const last = String(data[data.length - 1]?.[xKey] ?? '')
    const peaks = series
      .map((s) => {
        const label = s.label ?? chart?.labelOf(s.key) ?? s.key
        const peak = data.reduce((m, r) => Math.max(m, Number(r?.[s.key] ?? 0)), 0)
        return `${label} peak ${peak}`
      })
      .join(', ')
    return `Chart, ${data.length} points from ${first} to ${last}; ${peaks}`
  })

  let ticks = $derived.by(() => {
    const n = data.length
    if (n === 0) return []
    const cap = Math.max(2, maxTicks)
    if (n <= cap) return data
    const picked = []
    for (let t = 0; t < cap; t++) {
      const idx = Math.round((t * (n - 1)) / (cap - 1))
      if (picked[picked.length - 1] !== data[idx]) picked.push(data[idx])
    }
    return picked
  })

  function colorFor(s, si) {
    return s.color ?? chart?.colorOf(s.key, si) ?? '#2563eb'
  }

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

  function linePath(key) {
    const pts = pointsOf(key)
    if (pts.length === 0) return ''
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  }

  function areaPath(key) {
    const pts = pointsOf(key)
    if (pts.length < 2) return ''
    const baseY = height - 8
    return `${linePath(key)} L ${pts[pts.length - 1].x} ${baseY} L ${pts[0].x} ${baseY} Z`
  }

  function pointLabel(row) {
    const head = String(row?.[xKey] ?? '')
    const parts = series.map((s) => `${s.label ?? chart?.labelOf(s.key) ?? s.key} ${row?.[s.key] ?? 0}`)
    return parts.length > 0 ? `${head}: ${parts.join(', ')}` : head
  }

  function hoverRow(row, ri) {
    if (typeof ri === 'number') focusIdx = ri
    if (!chart) return
    chart.setHovered({
      label: String(row?.[xKey] ?? ''),
      values: series.map((s, i) => ({
        key: s.key,
        label: s.label ?? chart.labelOf(s.key),
        color: colorFor(s, i),
        value: row?.[s.key] ?? 0,
      })),
    })
  }

  function bindHit(ri) {
    return (node) => {
      hitEls[ri] = node
      return () => {
        if (hitEls[ri] === node) hitEls[ri] = null
      }
    }
  }

  function onHitKey(ev, ri) {
    const n = data.length
    if (n === 0) return
    let next = -1
    if (ev.key === 'ArrowRight') next = Math.min(n - 1, ri + 1)
    else if (ev.key === 'ArrowLeft') next = Math.max(0, ri - 1)
    else if (ev.key === 'Home') next = 0
    else if (ev.key === 'End') next = n - 1
    else if (ev.key === 'Escape') {
      chart?.setHovered(null)
      return
    }
    if (next >= 0 && next !== ri) {
      ev.preventDefault?.()
      focusIdx = next
      hoverRow(data[next], next)
      if (hitEls[next]) focus(hitEls[next], { preventScroll: true })
    }
  }
</script>

<box {...rest} class={cn('flex flex-col gap-2 w-full', className)}>
  <box
    role="img"
    aria-label={summaryLabel}
    class="relative w-full border-b border-border"
    {height}
    onpointerleave={() => chart?.setHovered(null)}>
    {#each series as s, si (s.key)}
      {#if fillArea}
        <svg viewBox={`0 0 ${width} ${height}`} class="absolute inset-0 w-full h-full opacity-20 pointer-events-none">
          <path d={areaPath(s.key)} fill={colorFor(s, si)} stroke="none" />
        </svg>
      {/if}
      <svg viewBox={`0 0 ${width} ${height}`} class="absolute inset-0 w-full h-full pointer-events-none">
        <path
          d={linePath(s.key)}
          fill="none"
          stroke={colorFor(s, si)}
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round" />
      </svg>
    {/each}

    {#if series.length > 0 && data.length > 0}
      <box class="absolute inset-0 flex flex-row w-full h-full">
        {#each data as row, ri (row?.[xKey] ?? ri)}
          <button
            {@attach bindHit(ri)}
            type="button"
            tabindex={ri === Math.min(focusIdx, data.length - 1) ? 0 : -1}
            aria-label={pointLabel(row)}
            objectName={`chart-point-${ri}`}
            class="flex-1 h-full bg-transparent border-0 p-0 cursor-crosshair outline-none focus-visible:bg-accent/20 hover:bg-accent/10"
            onpointerenter={() => hoverRow(row, ri)}
            onfocus={() => hoverRow(row, ri)}
            onblur={() => chart?.setHovered(null)}
            onkeydown={(ev) => onHitKey(ev, ri)} />
        {/each}
      </box>
    {/if}
  </box>

  <box class="flex justify-between w-full px-1">
    {#each ticks as row, ti (row?.[xKey] ?? ti)}
      <text class="text-xs text-muted-foreground whitespace-nowrap">{String(row?.[xKey] ?? '')}</text>
    {/each}
  </box>
</box>
