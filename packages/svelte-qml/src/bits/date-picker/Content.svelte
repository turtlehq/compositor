<script>
  // Opens on the day that is chosen, or on today.
  import PopoverContent from '../popover/Content.svelte'
  import { pickerContext } from './context.js'

  let { ref = $bindable(null), onOpenAutoFocus = undefined, ...rest } = $props()
  const picker = pickerContext.get()

  function focusDay(event) {
    onOpenAutoFocus?.(event)
    if (!event.defaultPrevented && picker.calendar?.focusDay()) event.preventDefault()
  }
</script>

<PopoverContent bind:ref onOpenAutoFocus={focusDay} {...rest} />
