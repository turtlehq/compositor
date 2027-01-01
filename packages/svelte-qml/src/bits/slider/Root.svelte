<script>
  import { untrack } from 'svelte'
  import { releasePointerCapture, setPointerCapture } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { watchSize } from '../behaviors/watch-size.js'
  import { Slider, sliderContext } from './slider.svelte.js'

  let {
    ref = $bindable(null),
    /** 'single' has a number as its value, 'multiple' a list of them. */
    type,
    value = $bindable(),
    onValueChange = undefined,
    onValueCommit = undefined,
    disabled = false,
    min = 0,
    max = 100,
    /** A number, or a list of the values it can have. */
    step = 1,
    orientation = 'horizontal',
    autoSort = true,
    /** 'contain' keeps the thumbs in the slider, 'exact' puts their middle at the ends. */
    thumbPositioning = 'contain',
    /** In percent, in place of half a thumb. */
    trackPadding = undefined,
    // Always from the left, or from the bottom.
    // eslint-disable-next-line no-unused-vars
    dir = undefined,
    class: className = '',
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  if (value === undefined) value = type === 'multiple' ? [] : min

  const slider = new Slider(
    {
      get type() {
        return type
      },
      get value() {
        return value
      },
      get onValueCommit() {
        return onValueCommit
      },
      get disabled() {
        return disabled
      },
      get min() {
        return min
      },
      get max() {
        return max
      },
      get step() {
        return step
      },
      get orientation() {
        return orientation
      },
      get autoSort() {
        return autoSort
      },
      get thumbPositioning() {
        return thumbPositioning
      },
      get trackPadding() {
        return trackPadding
      },
    },
    (next) => {
      value = next
      onValueChange?.(next)
    },
  )
  sliderContext.set(slider)

  $effect(() => {
    void [slider.steps, value]
    untrack(() => slider.tidy())
  })

  function attach(node) {
    slider.node = node
    const off = watchSize(node, (size) => (slider.size = size))
    return () => {
      off()
      if (slider.node === node) slider.node = null
    }
  }

  const end = (event) => {
    releasePointerCapture(slider.node, event.pointerId)
    slider.release()
  }

  let own = $derived({
    ...mergeProps(
      {
        'data-orientation': orientation,
        'data-disabled': flag(disabled),
        'data-slider-root': '',
        onpointerdown: (event) => {
          if (slider.press(event)) setPointerCapture(slider.node, event.pointerId)
        },
        onpointermove: (event) => slider.drag(event),
        onpointerup: end,
        onpointercancel: end,
      },
      rest,
    ),
    // A finger that drags it doesn't scroll the page.
    class: ['relative', orientation === 'vertical' ? 'touch-pan-x' : 'touch-pan-y', className],
  })

  const indexes = (count) => Array.from({ length: count }, (_, i) => i)
  // Only what is used is worked out: a slider can have thousands of steps.
  const told = {
    get thumbs() {
      return indexes(slider.thumbCount)
    },
    get ticks() {
      return indexes(slider.steps.count)
    },
    get thumbItems() {
      return slider.values.map((value, index) => ({ value, index }))
    },
    get tickItems() {
      return slider.steps.all().map((value, index) => ({ value, index }))
    },
  }
</script>

<Part bind:ref props={own} {attach} {told} {child} {children} />
