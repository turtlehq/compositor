<script>
  // A tick, or a label beside a tick or a thumb.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { watchSize } from '../behaviors/watch-size.js'
  import { sliderContext } from './slider.svelte.js'

  let { ref = $bindable(null), part, index, position = undefined, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const slider = sliderContext.get()
  let size = $state.raw({ width: 0, height: 0 })
  let ofThumb = $derived(part === 'thumb-label')
  let isLabel = $derived(part !== 'tick')
  let value = $derived(ofThumb ? slider.values[index] : slider.steps.at(index))
  let beside = $derived(isLabel ? (position ?? (slider.vertical ? 'left' : 'top')) : null)
  // The first tick starts where the slider does, and the last ends where it does.
  let before = $derived(isLabel ? 0.5 : index === 0 ? 0 : index === slider.steps.count - 1 ? 1 : 0.5)

  const attach = (node) => watchSize(node, (now) => (size = now))

  let own = $derived({
    'data-orientation': slider.props.orientation,
    'data-disabled': flag(slider.props.disabled),
    'data-value': value,
    'data-bounded': ofThumb ? undefined : flag(slider.isBounded(value)),
    'data-selected': ofThumb ? undefined : flag(slider.values.includes(value)),
    'data-active': ofThumb ? flag(slider.active === index) : undefined,
    'data-position': beside ?? undefined,
    [`data-slider-${part}`]: '',
    ...rest,
    ...slider.place(value ?? slider.props.min, size, { before, beside }),
    class: ['absolute', className],
  })
</script>

<Part bind:ref props={own} {attach} {child} {children} />
