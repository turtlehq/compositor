<script>
  import Piece from './Piece.svelte'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<!-- A table's row is side by side by itself. -->
<Piece bind:ref part="grid-row" role="row" class={['flex', className]} {...rest} />
