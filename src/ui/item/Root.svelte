<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  const VARIANTS = {
    default: 'border-transparent bg-transparent',
    outline: 'border-border bg-transparent',
    muted: 'border-transparent bg-muted/50',
  }
  const SIZES = {
    default: 'gap-4 p-4',
    sm: 'gap-2.5 px-4 py-3',
  }

  let { ref = $bindable(null), variant = 'default', size = 'default', class: className = '', ...rest } = $props()
</script>

<Part
  bind:ref
  role="listitem"
  base={cn(
    'flex flex-wrap items-center rounded-md border text-sm text-foreground transition-colors duration-100',
    VARIANTS[variant] ?? VARIANTS.default,
    SIZES[size] ?? SIZES.default,
  )}
  class={className}
  {...rest} />

