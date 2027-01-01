<script>
  // Shared location bar backed by the entity resolver with <portal> autocomplete popup.
  import { blur, focus } from '#platform'
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'
  import EntityPopup from './EntityPopup.svelte'
  import { stepSelectionIndex } from './mention-helpers.js'

  let {
    value = $bindable(''),
    resolve = null,
    icon = '',
    placeholder = 'Jump to entity, file, tab, or command…',
    ariaLabel = 'Location',
    objectName = 'location-bar',
    fieldClass = '',
    inputClass = '',
    onOpen = undefined,
    onNavigate = undefined
  } = $props()

  let fieldFocused = $state(false)
  let dismissed = $state(false)
  let selectedIndex = $state(0)
  let fieldRef = $state(null)
  const attachFieldRef = bindRefAttach(
    () => fieldRef,
    (v) => (fieldRef = v)
  )

  const items = $derived.by(() => {
    if (!fieldFocused || dismissed || typeof resolve !== 'function') return []
    const q = String(value ?? '').trim()
    if (!q) return []
    const res = resolve(q, { surface: 'location-bar', limit: 8 })
    if (Array.isArray(res)) return res
    if (res && Array.isArray(res.items)) return res.items
    return []
  })

  $effect(() => {
    void value
    void items.length
    if (selectedIndex >= items.length) selectedIndex = 0
  })

  function pick(ref, action = 'open') {
    if (!ref) return
    dismissed = true
    selectedIndex = 0
    onOpen?.(ref, { action })
    blur(fieldRef)
  }

  function handleKeyDown(ev) {
    const key = ev?.key
    if (items.length > 0) {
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
      if (key === 'Enter') {
        ev.preventDefault?.()
        const ref = items[selectedIndex] ?? items[0]
        pick(ref, ev.shiftKey ? 'split' : 'open')
        return
      }
    }
    if (key === 'Enter') {
      ev.preventDefault?.()
      if (String(value ?? '').trim()) onNavigate?.(value)
    } else if (key === 'Escape') {
      ev.preventDefault?.()
      dismissed = true
      blur(fieldRef)
    }
  }
</script>

<box
  objectName={`${objectName}-field`}
  class={cn('flex flex-row items-center gap-1.5 flex-1 min-w-0 h-6 px-2 rounded bg-transparent', fieldClass)}>
  {#if icon}
    <icon name={icon} class="w-3 h-3 shrink-0 text-muted-foreground"></icon>
  {/if}
  <input
    {@attach attachFieldRef}
    objectName={`${objectName}-text`}
    aria-label={ariaLabel}
    {placeholder}
    class={cn('flex-1 min-w-0 h-full bg-transparent text-[11px] leading-[16px] text-foreground outline-none', inputClass)}
    {value}
    oninput={(ev) => {
      value = ev?.target?.value ?? value
      dismissed = false
    }}
    onfocus={() => {
      fieldFocused = true
      dismissed = false
      focus(fieldRef)
    }}
    onblur={() => { fieldFocused = false }}
    onkeydown={handleKeyDown} />
</box>

<EntityPopup
  open={fieldFocused && !dismissed && items.length > 0}
  anchorEl={fieldRef}
  {items}
  {selectedIndex}
  side="bottom"
  align="start"
  objectName={`${objectName}-popup`}
  ariaLabel="Location suggestions"
  onHoverIndex={(i) => { selectedIndex = i }}
  onSelect={(ref) => pick(ref, 'open')} />
