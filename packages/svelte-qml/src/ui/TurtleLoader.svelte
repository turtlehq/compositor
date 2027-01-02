<script>
  // The Turtle mark as a loader: a soft highlight travels from the shell around
  // the six rim tiles. Same paths in Qt and in the browser; the fill changes on
  // each frame, so there are no Qt-unsupported style or transform animations.
  import { getTheme, onThemeChange } from '../theme/theme.js'
  import { onMotionChange, prefersReducedMotion } from '../theme/motion.js'
  import Part from './Part.svelte'
  import {
    TURTLE_LOADER_DEFAULT_DURATION,
    TURTLE_TILES,
    turtleFills,
    turtleStaticFills,
  } from './turtle-loader.js'

  let {
    ref = $bindable(null),
    label = 'Loading',
    duration = TURTLE_LOADER_DEFAULT_DURATION,
    class: className = '',
    ...rest
  } = $props()

  let themeColors = getTheme().colors
  let reduced = $state(prefersReducedMotion())
  let fills = $state(turtleFills(0, themeColors))

  $effect(() =>
    onMotionChange(() => {
      reduced = prefersReducedMotion()
    }),
  )

  $effect(() =>
    onThemeChange((next) => {
      themeColors = next.colors
      if (reduced) fills = turtleStaticFills(themeColors)
    }),
  )

  $effect(() => {
    if (reduced) {
      fills = turtleStaticFills(themeColors)
      return
    }
    const wanted = Number(duration)
    const ms = Number.isFinite(wanted) && wanted > 0 ? wanted : TURTLE_LOADER_DEFAULT_DURATION
    let started = null
    let frame = 0
    const tick = (now) => {
      const time = typeof now === 'number' ? now : Date.now()
      if (started === null) started = time
      fills = turtleFills(((time - started) % ms) / ms, themeColors)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  })
</script>

<Part
  bind:ref
  role="status"
  aria-label={label}
  base="flex items-center justify-center size-4 text-muted-foreground"
  class={className}
  {...rest}>
  <svg viewBox="0 0 800 800" class="w-full h-full" aria-hidden="true">
    {#each TURTLE_TILES as tile, i (tile.name)}
      <path d={tile.d} fill={fills[i]} />
    {/each}
  </svg>
</Part>
