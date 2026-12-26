<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="pointer-events-none absolute right-1 top-1.5 flex h-5 min-w-5 items-center justify-center px-1 text-xs font-medium text-sidebar-foreground group-data-[collapsible=icon]:hidden" {...rest} />
