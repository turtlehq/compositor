<script>
  import Part from '../Part.svelte'

  const VARIANTS = {
    default: 'flex items-center justify-center shrink-0 gap-2 bg-transparent',
    icon: 'flex items-center justify-center shrink-0 size-8 rounded-sm border border-border bg-muted text-foreground',
    image: 'flex items-center justify-center shrink-0 size-10 overflow-hidden rounded-sm',
  }

  let { ref = $bindable(null), variant = 'default', class: className = '', ...rest } = $props()
</script>

<Part bind:ref base={VARIANTS[variant] ?? VARIANTS.default} class={className} {...rest} />

