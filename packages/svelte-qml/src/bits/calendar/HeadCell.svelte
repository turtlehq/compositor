<script>
  import Piece from './Piece.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Piece bind:ref part="head-cell" role="columnheader" {...rest} />
