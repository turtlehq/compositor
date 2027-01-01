<script>
  import Part from '../Part.svelte'
  import { uniqueId } from '../../bits/context.js'
  import { formContext, formFieldContext } from './context.js'

  let { ref = $bindable(null), form = undefined, name, class: className = '', children = undefined, ...rest } = $props()

  const parentForm = formContext.find()
  // svelte-ignore state_referenced_locally
  const activeForm = form ?? parentForm
  if (!parentForm && activeForm) formContext.set(activeForm)

  const id = uniqueId('form-field')
  const descriptionId = `${id}-description`
  const errorId = `${id}-error`

  formFieldContext.set({
    get form() { return form ?? parentForm },
    get name() { return name },
    id,
    descriptionId,
    errorId,
    get errors() {
      const f = form ?? parentForm
      return f?.errors?.[name] ?? []
    },
  })
</script>

<Part bind:ref base="flex flex-col gap-1.5 w-full" class={className} {...rest}>
  {@render children?.()}
</Part>

