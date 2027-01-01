<script>
  // Input with inline `@` mention autocomplete popup backed by the shared entity resolver.
  import Input from '../Input.svelte'
  import EntityPopup from './EntityPopup.svelte'
  import {
    applyMentionSelection,
    extractMentionTrigger,
    stepSelectionIndex
  } from './mention-helpers.js'

  let {
    value = $bindable(''),
    resolve = null,
    placeholder = '',
    ariaLabel = '',
    objectName = '',
    popupObjectName = 'mention-popup',
    popupSide = 'top',
    class: className = '',
    onSubmit = undefined,
    onSelectMention = undefined
  } = $props()

  let inputEl = $state(null)
  let focused = $state(false)
  let selectedIndex = $state(0)
  let dismissedAt = $state(-1)

  const trigger = $derived(extractMentionTrigger(value))
  const active = $derived(
    Boolean(focused && trigger.active && dismissedAt !== trigger.start && typeof resolve === 'function')
  )
  const items = $derived.by(() => {
    if (!active) return []
    const res = resolve(`@${trigger.query}`, { surface: 'mention', limit: 8 })
    if (Array.isArray(res)) return res
    if (res && Array.isArray(res.items)) return res.items
    return []
  })

  $effect(() => {
    if (!trigger.active) dismissedAt = -1
  })

  $effect(() => {
    void trigger.query
    void items.length
    if (selectedIndex >= items.length) selectedIndex = 0
  })

  function pick(ref) {
    if (!ref || !trigger.active) return
    value = applyMentionSelection(value, trigger, ref)
    selectedIndex = 0
    dismissedAt = -1
    onSelectMention?.(ref)
  }

  function handleKeyDown(ev) {
    const key = ev?.key
    if (active && items.length > 0) {
      if (key === 'ArrowDown') {
        ev.preventDefault?.()
        selectedIndex = stepSelectionIndex(selectedIndex, 1, items.length)
        return
      }
      if (key === 'ArrowUp') {
        ev.preventDefault?.()
        selectedIndex = stepSelectionIndex(selectedIndex, -1, items.length)
        return
      }
      if (key === 'Enter' || key === 'Tab') {
        ev.preventDefault?.()
        pick(items[selectedIndex] ?? items[0])
        return
      }
      if (key === 'Escape') {
        ev.preventDefault?.()
        dismissedAt = trigger.start
        return
      }
    }
    if (key === 'Enter') {
      ev.preventDefault?.()
      onSubmit?.(value)
    }
  }
</script>

<Input
  bind:ref={inputEl}
  bind:value
  {objectName}
  aria-label={ariaLabel}
  {placeholder}
  class={className}
  onfocus={() => { focused = true }}
  onblur={() => { focused = false }}
  onkeydown={handleKeyDown} />

<EntityPopup
  open={active && items.length > 0}
  anchorEl={inputEl}
  {items}
  {selectedIndex}
  side={popupSide}
  align="start"
  objectName={popupObjectName}
  ariaLabel="Mention suggestions"
  onHoverIndex={(i) => { selectedIndex = i }}
  onSelect={pick} />
