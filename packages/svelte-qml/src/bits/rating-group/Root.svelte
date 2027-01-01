<script>
  import { focus, getRect, pointOf } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { ratingGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    value = $bindable(0),
    min = 0,
    max = 5,
    allowHalf = false,
    disabled = false,
    readonly = false,
    required = false,
    hoverPreview = true,
    orientation = 'horizontal',
    'aria-valuetext': ariaValuetext = undefined,
    onValueChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  let rootRef = $state.raw(null)
  let hoverValue = $state(null)
  let keySequence = ''
  let keyTimer

  let shown = $derived(hoverValue ?? value)
  let items = $derived(
    Array.from({ length: max }, (_, i) => {
      const itemValue = i + 1
      const halfValue = itemValue - 0.5
      const state = shown >= itemValue ? 'active' : allowHalf && shown >= halfValue ? 'partial' : 'inactive'
      return { index: i, state }
    }),
  )
  let valueText = $derived(
    typeof ariaValuetext === 'function' ? ariaValuetext(value, max) : (ariaValuetext ?? `${value} out of ${max}`),
  )

  function clamp(next) {
    return Math.max(min, Math.min(max, next))
  }

  function setValue(next) {
    if (disabled || readonly) return
    const snapped = allowHalf ? Math.round(next * 2) / 2 : Math.round(next)
    const now = clamp(snapped)
    if (now === value) return
    value = now
    onValueChange?.(now)
  }

  function setHover(next) {
    if (disabled || readonly || !hoverPreview) return
    hoverValue = next === null ? null : clamp(next)
  }

  function ratingFromPointer(index, event, node) {
    const whole = index + 1
    if (!allowHalf) return whole
    const rect = getRect(node)
    const at = pointOf(event)
    const size = orientation === 'vertical' ? rect.height : rect.width
    if (size <= 0) return whole
    const pos = orientation === 'vertical' ? (at.y - rect.y) / size : (at.x - rect.x) / size
    return pos < 0.5 ? whole - 0.5 : whole
  }

  function clearKeys() {
    keySequence = ''
    clearTimeout(keyTimer)
  }

  ratingGroupContext.set({
    ratingFromPointer,
    setHover,
    setValue,
    focusRoot: () => focus(rootRef),
    get value() {
      return value
    },
    get min() {
      return min
    },
    get disabled() {
      return disabled
    },
    get readonly() {
      return readonly
    },
    get hoverPreview() {
      return hoverPreview
    },
    get shown() {
      return shown
    },
    get orientation() {
      return orientation
    },
    get allowHalf() {
      return allowHalf
    },
  })

  $effect(() => () => clearTimeout(keyTimer))

  let told = $derived({ items, value, max })
  let own = $derived(
    mergeProps(
      {
        role: 'slider',
        'aria-valuenow': value,
        'aria-valuemin': min,
        'aria-valuemax': max,
        'aria-valuetext': valueText,
        'aria-orientation': orientation,
        'aria-required': required ? true : undefined,
        'aria-disabled': disabled ? true : undefined,
        'aria-label': 'Rating',
        tabindex: disabled ? -1 : 0,
        'data-orientation': orientation,
        'data-disabled': flag(disabled),
        'data-readonly': flag(readonly),
        'data-rating-group-root': '',
        onpointerleave: () => setHover(null),
        onkeydown: (event) => {
          if (disabled || readonly) return
          const step = allowHalf ? 0.5 : 1
          const go = {
            ArrowUp: value + step,
            ArrowRight: value + step,
            ArrowDown: value - step,
            ArrowLeft: value - step,
            PageUp: value + 1,
            PageDown: value - 1,
            Home: min,
            End: max,
          }[event.key]
          if (go !== undefined) {
            event.preventDefault()
            clearKeys()
            hoverValue = null
            setValue(go)
            return
          }
          if (allowHalf && event.key === '.') {
            event.preventDefault()
            keySequence += '.'
            return
          }
          if (allowHalf && event.key === '5' && /^\d+\.$/.test(keySequence)) {
            event.preventDefault()
            const next = parseFloat(`${keySequence}5`)
            if (next >= min && next <= max) setValue(next)
            clearKeys()
            return
          }
          const num = parseInt(event.key, 10)
          if (!Number.isNaN(num) && event.key?.length === 1) {
            event.preventDefault()
            if (num >= min && num <= max) {
              setValue(num)
              if (allowHalf) {
                keySequence = String(num)
                clearTimeout(keyTimer)
                keyTimer = setTimeout(clearKeys, 1000)
              }
            }
            return
          }
          clearKeys()
        },
      },
      rest,
    ),
  )

  function attach(node) {
    rootRef = node
    return () => {
      if (rootRef === node) rootRef = null
    }
  }
</script>

<Part bind:ref props={own} {attach} {told} {child} {children} />
