<script>
  import Piece from './Piece.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Piece bind:ref part="grid-body" role="rowgroup" {...rest} />
