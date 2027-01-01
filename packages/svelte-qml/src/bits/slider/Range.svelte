<script>
  // From the start to the thumb, or between the first thumb and the last.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { sliderContext } from './slider.svelte.js'

  let { ref = $bindable(null), class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const slider = sliderContext.get()
  let own = $derived({
    'data-orientation': slider.props.orientation,
    'data-disabled': flag(slider.props.disabled),
    'data-slider-range': '',
    ...rest,
    ...slider.range,
    class: ['absolute', className],
  })
</script>

<Part bind:ref props={own} {child} {children} />
