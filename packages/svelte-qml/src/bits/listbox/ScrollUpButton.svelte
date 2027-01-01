<script>
  import ScrollButton from './ScrollButton.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<ScrollButton bind:ref way={-1} {...rest} />
