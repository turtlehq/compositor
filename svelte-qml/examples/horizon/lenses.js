// Shell rail lenses. Workbench is the existing workspace surface; the other
// lenses are placeholders until their projections land.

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

export function lensById(id, lenses = LENSES) {
  if (id === AGENT_LENS.id) return AGENT_LENS
  return lenses.find((lens) => lens.id === id) ?? lenses[0] ?? LENSES[0]
}
