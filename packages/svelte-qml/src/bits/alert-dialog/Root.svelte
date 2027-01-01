<script>
  // A dialog that wants an answer: a press outside doesn't close it.
  import Root from '../dialog/Root.svelte'

  let { open = $bindable(false), ...rest } = $props()
</script>

<Root {...rest} name="alert-dialog" bind:open />
