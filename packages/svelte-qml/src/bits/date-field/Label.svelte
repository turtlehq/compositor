<script>
  // A press goes to the first segment.
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { fieldsContext } from './field.svelte.js'

  let { ref = $bindable(null), id = uniqueId('field-label'), child = undefined, children = undefined, ...rest } = $props()

  const fields = fieldsContext.get()
  $effect(() => {
    fields.labelId = id
  })

  let own = $derived(
    mergeProps(
      {
        id,
        'data-invalid': flag(fields.isInvalid),
        'data-disabled': flag(fields.props.disabled),
        [`data-${fields.name}-label`]: '',
        onclick: () => {
          if (!fields.props.disabled) fields.segments.first()
        },
      },
      rest,
    ),
  )
</script>

<Part bind:ref props={own} {child} {children} />
