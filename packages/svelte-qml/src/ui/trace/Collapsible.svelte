<script>
  import { Root } from '../collapsible/index.js'

  let { ref = $bindable(null), open = $bindable(false), class: className = '', children = undefined, ...rest } = $props()
</script>

<Root bind:ref bind:open data-slot="trace-collapsible" class={className} {...rest}>
  {@render children?.()}
</Root>