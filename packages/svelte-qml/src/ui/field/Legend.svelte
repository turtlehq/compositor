<script>
  import Part from '../Part.svelte'

  const VARIANTS = {
    legend: 'text-base font-medium text-foreground',
    label: 'text-sm font-medium text-foreground',
  }

  let { ref = $bindable(null), variant = 'legend', class: className = '', ...rest } = $props()
</script>

<Part bind:ref base={VARIANTS[variant] ?? VARIANTS.legend} class={className} {...rest} />

