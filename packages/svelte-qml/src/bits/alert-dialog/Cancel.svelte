<script>
  import Close from '../dialog/Close.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Close bind:ref {...rest} part="cancel" />
