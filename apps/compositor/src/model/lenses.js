// Shell rail lenses. Workbench is the existing workspace surface; the other
// lenses are placeholders until their projections land.
// QV4-safe: avoid .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(),
// .toSpliced(), and structuredClone().

export const AGENT_LENS = { id: 'agent', label: 'Agent', icon: 'message-square' }

export const AGENT_CONVERSATIONS = [
  'Workspace overview',
  'Pane layout questions',
  'Recent notes',
  'Calendar planning'
]

export const LENSES = [
  { id: 'workbench', label: 'Workbench', icon: 'panels-top-left' },
  { id: 'inbox', label: 'Inbox', icon: 'mail' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'notes', label: 'Notes', icon: 'file' },
  { id: 'library', label: 'Library', icon: 'folder' }
]

export const DEFAULT_RAIL_LENSES = [AGENT_LENS, ...LENSES]

export function lensById(id, lenses = DEFAULT_RAIL_LENSES) {
  if (id === AGENT_LENS.id) {
    const found = Array.isArray(lenses) ? lenses.find((lens) => lens.id === AGENT_LENS.id) : null
    return found ?? AGENT_LENS
  }
  return (Array.isArray(lenses) ? lenses.find((lens) => lens.id === id) : null) ??
    (Array.isArray(lenses) ? lenses[0] : null) ??
    LENSES[0]
}

export function canRemoveLens(list, id) {
  return Boolean(id && id !== 'workbench' && Array.isArray(list) && list.length > 1)
}

export function normalizeRailLenses(raw) {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_RAIL_LENSES.map((l) => ({ ...l }))
  }
  const seen = new Set()
  const out = []
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i]
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue
    seen.add(item.id)
    const entry = {
      id: item.id,
      label: typeof item.label === 'string' && item.label.length > 0 ? item.label : item.id,
      icon: typeof item.icon === 'string' && item.icon.length > 0 ? item.icon : 'search'
    }
    if (item.custom) entry.custom = true
    out.push(entry)
  }
  if (out.length === 0) {
    return DEFAULT_RAIL_LENSES.map((l) => ({ ...l }))
  }
  if (!seen.has('workbench')) {
    out.unshift({ ...LENSES[0] })
  }
  return out
}

export function reorderRailLenses(list, fromId, toIndex) {
  if (!Array.isArray(list) || list.length <= 1) return Array.isArray(list) ? list.slice() : []
  const fromIdx = list.findIndex((lens) => lens.id === fromId)
  if (fromIdx === -1) return list.slice()
  const clamped = Math.max(0, Math.min(list.length - 1, Math.round(toIndex)))
  if (clamped === fromIdx) return list.slice()
  const next = list.slice()
  const moved = next.splice(fromIdx, 1)[0]
  next.splice(clamped, 0, moved)
  return next
}

export function moveRailLens(list, id, delta) {
  if (!Array.isArray(list) || list.length <= 1) return Array.isArray(list) ? list.slice() : []
  const idx = list.findIndex((lens) => lens.id === id)
  if (idx === -1) return list.slice()
  return reorderRailLenses(list, id, idx + delta)
}

export function removeRailLens(list, id, activeId) {
  if (!canRemoveLens(list, id)) {
    return { lenses: Array.isArray(list) ? list.slice() : [], nextActiveId: activeId, removed: false }
  }
  const idx = list.findIndex((lens) => lens.id === id)
  if (idx === -1) {
    return { lenses: list.slice(), nextActiveId: activeId, removed: false }
  }
  const next = list.slice()
  next.splice(idx, 1)
  let nextActiveId = activeId
  if (activeId === id) {
    const neighbor = next[Math.min(idx, next.length - 1)]
    nextActiveId = neighbor ? neighbor.id : 'workbench'
  }
  return { lenses: next, nextActiveId, removed: true }
}
