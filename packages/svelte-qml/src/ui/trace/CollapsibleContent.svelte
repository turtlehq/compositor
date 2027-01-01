<script>
  import { Content } from '../collapsible/index.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Content
  bind:ref
  data-slot="trace-collapsible-content"
  class={className}
  {...rest}>
  {@render children?.()}
</Content>