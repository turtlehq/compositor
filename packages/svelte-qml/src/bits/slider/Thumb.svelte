<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { watchSize } from '../behaviors/watch-size.js'
  import { sliderContext } from './slider.svelte.js'

  let { ref = $bindable(null), index, disabled = false, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const slider = sliderContext.get()
  let isDisabled = $derived(Boolean(disabled || slider.props.disabled))
  let value = $derived(slider.values[index])
  let active = $derived(slider.active === index)

  function attach(node) {
    const offThumb = slider.addThumb(index, node, () => isDisabled)
    const offSize = watchSize(node, (size) => (slider.thumbSize = size))
    return () => {
      offThumb()
      offSize()
    }
  }

  let own = $derived({
    ...mergeProps(
      {
        role: 'slider',
        'aria-valuemin': slider.props.min,
        'aria-valuemax': slider.props.max,
        'aria-valuenow': value,
        'aria-disabled': isDisabled,
        'aria-orientation': slider.props.orientation,
        tabindex: isDisabled ? -1 : 0,
        'data-value': value,
        'data-orientation': slider.props.orientation,
        'data-active': flag(active),
        'data-disabled': flag(isDisabled),
        'data-slider-thumb': '',
        onkeydown: (event) => {
          if (!isDisabled) slider.onKeyDown(event, index)
        },
      },
      rest,
    ),
    ...slider.place(value ?? slider.props.min, slider.thumbSize),
    class: ['absolute', className],
  })
</script>

<Part bind:ref props={own} {attach} told={{ active }} {child} {children} />
