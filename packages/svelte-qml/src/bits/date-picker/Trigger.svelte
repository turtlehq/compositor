<script>
  // Among the segments, so Left and Right get to it too.
  import { mergeProps } from '../merge-props.js'
  import PopoverTrigger from '../popover/Trigger.svelte'
  import { fieldsContext } from '../date-field/field.svelte.js'

  let { ref = $bindable(null), ...rest } = $props()

  const fields = fieldsContext.get()
  let node = null
  function attach(el) {
    node = el
    return fields.segments.add(el)
  }

  let own = $derived(
    mergeProps(
      {
        'data-segment': 'trigger',
        onkeydown: (event) => {
          if (event.key === 'ArrowLeft') fields.segments.back(node)
          else if (event.key === 'ArrowRight') fields.segments.next(node)
        },
      },
      rest,
    ),
  )
</script>

<PopoverTrigger {@attach attach} bind:ref disabled={fields.props.disabled} {...own} />
