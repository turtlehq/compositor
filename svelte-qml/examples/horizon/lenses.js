// Shell rail lenses. Workbench is the existing workspace surface; the other
// lenses are placeholders until their projections land.

export const LENSES = [
  { id: 'workbench', label: 'Workbench', icon: 'panels-top-left' },
  { id: 'inbox', label: 'Inbox', icon: 'mail' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'notes', label: 'Notes', icon: 'file' },
  { id: 'library', label: 'Library', icon: 'folder' }
]

export function lensById(id) {
  return LENSES.find((lens) => lens.id === id) ?? LENSES[0]
}
