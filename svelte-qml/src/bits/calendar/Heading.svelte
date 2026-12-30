<script>
  import Piece from './Piece.svelte'
  import { calendarContext } from './calendar.svelte.js'

  let { ref = $bindable(null), children = undefined, ...rest } = $props()
  const root = calendarContext.get()
</script>

{#snippet written()}
  {#if children}{@render children({ headingValue: root.heading })}{:else}<text>{root.heading}</text>{/if}
{/snippet}

<!-- Root's label says the same. -->
<Piece bind:ref part="heading" aria-hidden={true} {...rest} children={written} />
