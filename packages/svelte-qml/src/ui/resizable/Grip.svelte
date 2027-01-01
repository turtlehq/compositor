<script>
  // Shared gradient resize grip pill used by ui/resizable/Handle, Sidebar.Root,
  // and split gutters across turtle-ui.
  import { cn } from '../cn.js'

  let {
    direction = 'horizontal',
    span = 0,
    inset = 8,
    thickness = 2,
    active = false,
    accentClass = 'via-[var(--hl-accent)]',
    class: className = ''
  } = $props()

  let isHoriz = $derived(direction === 'horizontal')
  let length = $derived(span > 0 ? Math.max(24, span - inset * 2) : 0)
</script>

<box
  width={span > 0 ? (isHoriz ? thickness : length) : undefined}
  height={span > 0 ? (isHoriz ? length : thickness) : undefined}
  class={cn(
    'rounded-full pointer-events-none transition-opacity duration-100',
    span > 0 ? '' : isHoriz ? 'w-0.5 h-full' : 'h-0.5 w-full',
    isHoriz ? 'bg-gradient-to-b' : 'bg-gradient-to-r',
    'from-transparent',
    accentClass,
    'to-transparent',
    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-data-[dragging]:opacity-100',
    className
  )} />
