<script>
  import Step from './Step.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Step bind:ref by={-1} {...rest} />
