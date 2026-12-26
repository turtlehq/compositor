<script>
  import { getCalendarContext } from './context.svelte.js'
  import { samePlain } from './date-math.js'

  let { date, class: className = '', children = undefined } = $props()

  const ctx = getCalendarContext()

  const day = $derived({ year: date.year, month: date.month, day: date.day })
  const unavailable = $derived(ctx.isDateUnavailable?.(day) ?? false)
  const selected = $derived(samePlain(ctx.value, day))
  const outside = $derived(date.outsideMonth === true)

  function select() {
    if (unavailable) return
    ctx.setValue(day)
  }

  function attachCell(node) {
    return ctx.registerCellFocus(day, () => node)
  }

  function handleKeyDown(ev) {
    if (unavailable) return
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    if (arrows.includes(ev.key)) {
      ctx.handleCellKeyDown(ev, day)
      return
    }
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault()
      select()
    }
  }
</script>

<button
  {@attach attachCell}
  type="button"
  role="gridcell"
  tabindex={unavailable ? -1 : ctx.isCellFocused(day) ? 0 : -1}
  aria-selected={selected}
  data-selected={selected ? '' : undefined}
  data-disabled={unavailable ? '' : undefined}
  data-outside-month={outside ? '' : undefined}
  disabled={unavailable}
  class={[
    'flex flex-1 min-w-0 h-9 items-center justify-center rounded-md transition-colors duration-100',
    'text-popover-foreground data-[selected]:bg-primary data-[selected]:text-primary-foreground',
    'data-[outside-month]:opacity-60',
    'data-[disabled]:opacity-30',
    'hover:bg-accent data-[selected]:hover:bg-primary/90',
    className,
  ]}
  onclick={select}
  onkeydown={handleKeyDown}>
  {#if children}
    {@render children()}
  {:else}
    <text class={['text-xs font-medium', selected ? 'text-primary-foreground' : 'text-popover-foreground']}>{date.day}</text>
  {/if}
</button>
