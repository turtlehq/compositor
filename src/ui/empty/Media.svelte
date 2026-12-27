<script>
  import Part from '../Part.svelte'

  const VARIANTS = {
    default: 'flex items-center justify-center shrink-0 mb-2 bg-transparent',
    icon: 'flex items-center justify-center shrink-0 mb-2 size-10 rounded-lg bg-muted text-foreground',
  }

  let { ref = $bindable(null), variant = 'default', class: className = '', ...rest } = $props()
</script>

<Part bind:ref base={VARIANTS[variant] ?? VARIANTS.default} class={className} {...rest} />

