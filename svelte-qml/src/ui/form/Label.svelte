<script>
  import Label from '../Label.svelte'
  import { cn } from '../cn.js'
  import { formFieldContext } from './context.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
  const field = formFieldContext.get()
</script>

<Label
  bind:ref
  for={field.id}
  {...rest}
  class={cn(field.errors.length > 0 && 'text-destructive', className)} />

