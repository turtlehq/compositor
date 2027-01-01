<script>
  import { nativeOptGroupContext } from './context.js'

  let { label, disabled = false, children = undefined } = $props()

  nativeOptGroupContext.set({
    get label() { return label },
    get disabled() { return disabled },
  })
</script>

{@render children?.()}

