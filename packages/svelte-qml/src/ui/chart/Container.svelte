<script>
  import { getTheme, onThemeChange } from '../../theme/theme.js'
  import Part from '../Part.svelte'
  import { chartContext } from './context.js'

  const PALETTE_TOKENS = ['blue', 'green', 'orange', 'magenta', 'red']

  let { ref = $bindable(null), config = {}, class: className = '', children = undefined, ...rest } = $props()

  let hovered = $state(null)
  let themeColors = $state(getTheme().colors)

  $effect(() => onThemeChange((next) => (themeColors = next.colors)))

  function resolveColor(key, i = 0) {
    const entry = config?.[key]
    if (entry?.token && themeColors?.[entry.token]) return themeColors[entry.token]
    if (entry?.color && themeColors?.[entry.color]) return themeColors[entry.color]
    if (entry?.color) return entry.color
    const fallback = PALETTE_TOKENS[i % PALETTE_TOKENS.length]
    return themeColors?.[fallback] ?? '#2563eb'
  }

  chartContext.set({
    get config() {
      return config
    },
    get hovered() {
      return hovered
    },
    setHovered(next) {
      hovered = next
    },
    colorOf(key, i = 0) {
      return resolveColor(key, i)
    },
    labelOf(key) {
      return config?.[key]?.label ?? key
    },
  })
</script>

<Part bind:ref base="relative flex flex-col gap-2 w-full" class={className} {...rest}>
  {@render children?.()}
</Part>
