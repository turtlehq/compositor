<script>
  import Title from '../dialog/Title.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Title bind:ref level={3} {...rest} />
