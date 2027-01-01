<script>
  import Part from '../Part.svelte'
  import { formFieldContext } from './context.js'

  let { ref = $bindable(null), ...rest } = $props()
  const field = formFieldContext.get()
</script>

<Part bind:ref id={field.descriptionId} base="flex text-xs text-muted-foreground" {...rest} />

