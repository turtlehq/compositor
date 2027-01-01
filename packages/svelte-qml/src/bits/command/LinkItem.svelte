<script>
  // An item that opens a page.
  import { openUrl } from '#platform'
  import Item from './Item.svelte'

  let { ref = $bindable(null), href = undefined, onSelect = undefined, ...rest } = $props()

  function open() {
    onSelect?.()
    if (href) openUrl(href)
  }
</script>

<Item bind:ref {...rest} data-href={href} onSelect={open} />
