<script>
  import Part from '../Part.svelte'
  import { setMenuItem } from './context.svelte.js'

  let { ref = $bindable(null), ...rest } = $props()

  // Counted outside of $state: an effect that adds one would run itself again.
  let actions = 0
  let hasAction = $state(false)
  const count = (by) => {
    actions += by
    hasAction = actions > 0
  }
  setMenuItem({
    get hasAction() {
      return hasAction
    },
    addAction() {
      count(1)
      return () => count(-1)
    },
  })
</script>

<Part bind:ref base="group/menu-item relative flex w-full flex-col" {...rest} />
