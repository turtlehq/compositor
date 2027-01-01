<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="group/menu-sub-item relative flex w-full flex-col" {...rest} />
