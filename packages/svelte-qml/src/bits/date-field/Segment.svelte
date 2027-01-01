<script>
  import { focus } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { fieldContext, fieldsContext } from './field.svelte.js'

  let {
    ref = $bindable(null),
    /** One of the parts that Input gives: 'day', 'hour', 'literal' and so on. */
    part,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const field = fieldContext.get()
  const fields = fieldsContext.get()
  // svelte-ignore state_referenced_locally
  const isLiteral = part === 'literal'
  // Not `ref`, which Svelte may have wrapped: this is compared with the others.
  let node = null
  function attach(el) {
    node = el
    return isLiteral ? undefined : fields.segments.add(el)
  }
  let isReadonly = $derived(part === 'timeZoneName' || field.isReadonly(part))

  let own = $derived(
    mergeProps(
      {
        ...field.shared,
        'data-segment': part,
        'data-readonly': flag(isReadonly),
        [`data-${field.isTime ? 'time' : 'date'}-field-segment`]: '',
      },
      isLiteral
        ? { 'aria-hidden': true }
        : {
            role: 'spinbutton',
            ...field.about(part),
            'aria-readonly': isReadonly,
            tabindex: field.props.disabled ? -1 : 0,
            onclick: () => {
              if (node && !field.props.disabled) focus(node)
            },
            onkeydown: (event) => field.onkeydown(event, part, node),
            onblur: () => field.leave(part),
          },
      rest,
    ),
  )
</script>

{#snippet text()}<text>{field.contents.find((one) => one.part === part)?.value}</text>{/snippet}

<Part bind:ref props={own} {attach} {child} children={children ?? text} />
