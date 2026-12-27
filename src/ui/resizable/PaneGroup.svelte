<script>
  import { getRect, onMoved } from '#platform'
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'
  import { resizableContext } from './context.js'

  let {
    ref = $bindable(null),
    direction = 'horizontal',
    onLayout = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let panes = $state([])
  let handles = $state([])
  let containerDim = $state(480)
  let nextPaneId = 1
  let nextHandleId = 1

  let usableDim = $derived(Math.max(0, containerDim - handles.length * 8))

  function normalizeDefaults(list) {
    const fixed = list.filter((p) => p.defaultSize != null)
    const open = list.filter((p) => p.defaultSize == null)
    if (open.length === 0) return list
    const used = fixed.reduce((sum, p) => sum + p.defaultSize, 0)
    const each = Math.max(0, 100 - used) / open.length
    return list.map((p) => (p.defaultSize == null ? { ...p, size: each } : { ...p, size: p.defaultSize }))
  }

  function registerPane({ defaultSize, minSize, maxSize }) {
    const id = nextPaneId++
    panes = normalizeDefaults([...panes, { id, defaultSize, size: defaultSize ?? 50, minSize, maxSize }])
    return {
      id,
      remove() {
        panes = normalizeDefaults(panes.filter((p) => p.id !== id))
      },
    }
  }

  function registerHandle() {
    const id = nextHandleId++
    handles = [...handles, id]
    return {
      id,
      index: () => handles.indexOf(id),
      remove() {
        handles = handles.filter((h) => h !== id)
      },
    }
  }

  function paneIndex(id) {
    return panes.findIndex((p) => p.id === id)
  }

  function isLastPane(id) {
    return panes.length > 0 && panes[panes.length - 1].id === id
  }

  function panePx(id) {
    const idx = paneIndex(id)
    if (idx < 0 || idx === panes.length - 1) return null
    return Math.round((usableDim * panes[idx].size) / 100)
  }

  function pairBounds(handleIndex) {
    const a = panes[handleIndex]
    const b = panes[handleIndex + 1]
    if (!a || !b) return { min: 0, max: 100, value: 50 }
    const total = a.size + b.size
    return {
      min: Math.round(Math.max(a.minSize, total - b.maxSize)),
      max: Math.round(Math.min(a.maxSize, total - b.minSize)),
      value: Math.round(a.size),
    }
  }

  function resize(handleIndex, deltaPct) {
    const a = panes[handleIndex]
    const b = panes[handleIndex + 1]
    if (!a || !b || !deltaPct) return
    const total = a.size + b.size
    const lo = Math.max(a.minSize, total - b.maxSize)
    const hi = Math.min(a.maxSize, total - b.minSize)
    const nextA = Math.round(Math.max(lo, Math.min(hi, a.size + deltaPct)) * 10) / 10
    const nextB = Math.round((total - nextA) * 10) / 10
    if (nextA === a.size && nextB === b.size) return
    const next = panes.slice()
    next[handleIndex] = { ...a, size: nextA }
    next[handleIndex + 1] = { ...b, size: nextB }
    panes = next
    onLayout?.(next.map((p) => p.size))
  }

  resizableContext.set({
    get direction() {
      return direction
    },
    get usableDim() {
      return usableDim
    },
    registerPane,
    registerHandle,
    isLastPane,
    panePx,
    pairBounds,
    resize,
  })

  const bindRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  function attachGroup(node) {
    const stopRef = bindRef(node)
    const measure = () => {
      const r = getRect(node)
      const dim = direction === 'horizontal' ? r.width : r.height
      if (dim > 8) containerDim = dim
    }
    queueMicrotask(measure)
    const offMoved = onMoved(node, measure)
    return () => {
      offMoved()
      stopRef?.()
    }
  }
</script>

<box
  {@attach attachGroup}
  data-orientation={direction}
  data-pane-group=""
  {...rest}
  class={cn('flex overflow-hidden w-full h-full', direction === 'horizontal' ? 'flex-row' : 'flex-col', className)}>
  {@render children?.()}
</box>

