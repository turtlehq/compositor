<script>
  import Part from '../Part.svelte'
  import { useSidebar } from './context.svelte.js'

  let { ref = $bindable(null), ...rest } = $props()

  const sidebar = useSidebar()
  let framed = $derived(sidebar.variant === 'inset' && !sidebar.isMobile)
  // Beside the open sidebar there is room already.
  let beside = $derived(sidebar.open ? (sidebar.side === 'left' ? 'ml-0' : 'mr-0') : '')
</script>

<Part
  bind:ref
  role="main"
  base={['relative flex min-h-0 min-w-0 flex-1 flex-col bg-background', framed && ['m-2 rounded-xl shadow-sm overflow-hidden', beside]]}
  {...rest} />
