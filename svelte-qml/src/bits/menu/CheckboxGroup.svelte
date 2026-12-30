<script>
  import Group from '../popup/Group.svelte'
  import { checkboxGroupContext } from './menu.svelte.js'

  let { ref = $bindable(null), value = $bindable([]), onValueChange = undefined, ...rest } = $props()

  checkboxGroupContext.set({
    has: (item) => value.includes(item),
    set(item, on) {
      value = on ? value.concat([item]) : value.filter((other) => other !== item)
      onValueChange?.(value)
    },
  })
</script>

<Group bind:ref kind="checkbox-group" {...rest} />
