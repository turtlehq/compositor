<script>
  import TurtleLoader from './TurtleLoader.svelte'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<TurtleLoader bind:ref label="Loading" class={className} {...rest} />
