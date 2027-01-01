<script>
  import Group from '../popup/Group.svelte'
  import { radioGroupContext } from './menu.svelte.js'

  let { ref = $bindable(null), value = $bindable(''), onValueChange = undefined, ...rest } = $props()

  radioGroupContext.set({
    get value() {
      return value
    },
    set(next) {
      if (value === next) return
      value = next
      onValueChange?.(next)
    },
  })
</script>

<Group bind:ref kind="radio-group" {...rest} />
