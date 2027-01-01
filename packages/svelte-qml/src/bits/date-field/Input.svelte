<script>
  // The segments of a field. In a range, `type` says whether it is the "start" or the "end".
  import Part from '../Part.svelte'
  import { fieldContext, fieldsContext } from './field.svelte.js'

  let { ref = $bindable(null), type = 'only', child = undefined, children = undefined, ...rest } = $props()

  const fields = fieldsContext.get()
  // svelte-ignore state_referenced_locally
  const field = fields.all[type]
  fieldContext.set(field)

  let own = $derived({
    role: 'group',
    'aria-labelledby': fields.labelId,
    'aria-describedby': field.isInvalid ? fields.props.errorMessageId : undefined,
    ...field.shared,
    [`data-${field.isTime ? 'time' : 'date'}-field-input`]: '',
    ...rest,
  })
</script>

<Part bind:ref props={own} told={{ segments: field.contents }} {child} {children} />
