<script>
  import { formFieldContext } from './context.js'

  let { children = undefined } = $props()
  const field = formFieldContext.get()

  let props = $derived({
    id: field.id,
    name: field.name,
    'aria-invalid': field.errors.length > 0 ? 'true' : undefined,
    'aria-describedby': field.errors.length > 0 ? field.errorId : field.descriptionId,
  })
</script>

{@render children?.({ props })}

