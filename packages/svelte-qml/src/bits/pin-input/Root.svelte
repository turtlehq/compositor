<script>
  // One field that can't be seen holds the value, over the cells, which show it.
  import { untrack } from 'svelte'
  import { createAttachmentKey } from 'svelte/attachments'
  import { focus, getCaret, getRect, onCaretMoved, pointOf, setCaret, setFieldText } from '#platform'
  import { bindRefAttach, withAttachment } from '../bind-ref.js'
  import { uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { changePasted, settleCaret } from './caret.js'
  import { pinInputContext } from './context.js'
  import { matchesPattern } from './patterns.js'

  let {
    ref = $bindable(null),
    inputRef = $bindable(null),
    value = $bindable(''),
    maxlength = 6,
    disabled = false,
    /** A regular expression, or the text of one, that the whole value has to match. */
    pattern = undefined,
    /** Changes what is pasted before it goes in, for instance to take out dashes. */
    pasteTransformer = undefined,
    onValueChange = undefined,
    onComplete = undefined,
    inputId = uniqueId('pin-input'),
    inputmode = 'numeric',
    autocomplete = 'one-time-code',
    textalign = 'left',
    // For the badges of password managers, which the cells leave no room for here.
    // eslint-disable-next-line no-unused-vars
    pushPasswordManagerStrategy = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let focused = $state(false)
  let hovering = $state(false)
  let caret = $state.raw({ start: 0, end: 0 })
  let node = null
  const cellNodes = new Map()

  const refKey = createAttachmentKey()
  const inputKey = createAttachmentKey()
  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )
  const attachInputRef = bindRefAttach(
    () => inputRef,
    (v) => (inputRef = v),
  )

  function attachInput(el) {
    node = el
    const offRef = attachInputRef(el)
    let waiting = false
    // Qt tells of a caret that moved while the text is still changing.
    const offCaret = onCaretMoved(el, () => {
      if (waiting) return
      waiting = true
      queueMicrotask(() => {
        waiting = false
        if (node === el && focused) settle()
      })
    })
    return () => {
      offCaret()
      offRef?.()
      node = null
    }
  }

  function select(at) {
    const now = getCaret(node)
    if (now.start !== at.start || now.end !== at.end) setCaret(node, at.start, at.end)
    if (caret.start !== at.start || caret.end !== at.end) caret = at
  }
  const settle = () => select(settleCaret(getCaret(node), caret, value.length, maxlength))

  function input(event) {
    const typed = event.target.value
    const next = (pasteTransformer ? changePasted(value, typed, caret, pasteTransformer) : typed).slice(0, maxlength)
    if (!matchesPattern(pattern, next)) {
      setFieldText(node, value)
      setCaret(node, caret.start, caret.end)
      return
    }
    if (next !== typed) setFieldText(node, next)
    if (next !== value) {
      value = next
      onValueChange?.(next)
    }
    settle()
  }

  /** A press on a cell selects what is in it, or goes to the end. */
  function press(event) {
    if (disabled) return
    const at = pointOf(event)
    for (const [el, getCell] of cellNodes) {
      const box = getRect(el)
      if (at.x < box.x || at.x >= box.x + box.width) continue
      const index = cells.indexOf(getCell())
      if (index >= 0) select(index < value.length ? { start: index, end: index + 1 } : endOf(value))
      return
    }
    settle()
  }
  const endOf = (text) => ({ start: Math.min(text.length, maxlength - 1), end: text.length })

  // svelte-ignore state_referenced_locally
  let lastLength = value.length
  $effect(() => {
    const now = value.length
    const full = lastLength < maxlength && now === maxlength
    lastLength = now
    if (full) untrack(() => onComplete?.(value))
  })

  let cells = $derived(
    Array.from({ length: maxlength }, (_, index) => {
      const char = value[index] ?? null
      const isActive = focused && (caret.start === caret.end ? index === caret.start : index >= caret.start && index < caret.end)
      return { char, isActive, hasFakeCaret: isActive && char === null }
    }),
  )

  pinInputContext.set({
    focus: () => {
      if (!disabled) focus(node)
    },
    addCell(el, getCell) {
      cellNodes.set(el, getCell)
      return () => cellNodes.delete(el)
    },
  })

  let told = $derived({ cells, isFocused: focused, isHovering: hovering })
  let own = $derived(
    withAttachment(
      {
        'data-pin-input-root': '',
        onpointerenter: () => (hovering = true),
        onpointerleave: () => (hovering = false),
        class: ['relative', className],
      },
      refKey,
      attachRef,
    ),
  )
  // What else is given goes to the field, as in Bits UI: it is what has the focus.
  let inputProps = $derived(
    withAttachment(
      {
        ...mergeProps(
          {
            id: inputId,
            'data-pin-input-input': '',
            autocomplete,
            inputmode,
            disabled,
            oninput: input,
            onkeydown: (event) => {
              if (event.ctrlKey || event.metaKey || event.key?.length !== 1) return
              if (!matchesPattern(pattern, event.key)) event.preventDefault()
            },
            onfocus: () => {
              focused = true
              select(endOf(value))
            },
            onblur: () => (focused = false),
            // Qt's field has no click, a browser's sets the caret after the press.
            onpointerup: press,
            onclick: press,
          },
          rest,
        ),
        value,
        class: ['absolute inset-0 opacity-0', `text-${textalign}`],
      },
      inputKey,
      attachInput,
    ),
  )
</script>

<box {...own}>
  {@render children?.(told)}
  <input {...inputProps} />
</box>
