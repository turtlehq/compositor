<script>
  import Piece from './Piece.svelte'
  import { calendarContext } from './calendar.svelte.js'

  let { ref = $bindable(null), ...rest } = $props()
  const root = calendarContext.get()
</script>

<Piece bind:ref part="grid" role="grid" aria-readonly={root.props.readonly} aria-disabled={root.props.disabled} {...rest} />
