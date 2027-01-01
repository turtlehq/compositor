<script>
  import { Root } from '../../bits/dialog/index.js'
  import { drawerContext } from './context.js'

  let {
    open = $bindable(false),
    direction = 'bottom',
    shouldScaleBackground = true,
    ...rest
  } = $props()

  drawerContext.set({
    get direction() {
      return direction
    },
    get shouldScaleBackground() {
      return shouldScaleBackground
    },
  })
</script>

<Root bind:open {...rest} />

