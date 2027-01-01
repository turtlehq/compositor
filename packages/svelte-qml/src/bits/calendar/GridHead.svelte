<script>
  import Piece from './Piece.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Piece bind:ref part="grid-head" role="rowgroup" {...rest} />
