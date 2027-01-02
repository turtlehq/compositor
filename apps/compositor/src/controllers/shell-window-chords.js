import { shortcutKey } from '../model/key-chords.js'
import { eventToChord, resolveKeymap } from '../model/keymap.js'

function fallbackDispatch(entry, api) {
  const tabApi = api.pinOpen && api.pinStageApi ? api.pinStageApi : api.stageApi
  const args = entry.args || {}
  switch (entry.command) {
    case 'tab.switch':
      tabApi?.switchFocusedTab?.(args.delta ?? 1)
      return true
    case 'tab.move':
      tabApi?.moveFocusedTab?.(args.delta ?? 1)
      return true
    case 'tab.new':
      tabApi?.addFocusedTab?.()
      return true
    case 'tab.close':
      tabApi?.closeFocusedTab?.()
      return true
    case 'tab.reopenClosed':
      api.reopenClosedTab?.()
      return true
    case 'tab.togglePin':
      if (api.pinOpen) api.unpinFocusedPinTab?.()
      else api.pinFocusedWorkspaceTab?.()
      return true
    case 'tab.toggleFullscreen':
      tabApi?.toggleViewFullscreen?.()
      return true
    case 'pane.close':
      tabApi?.closeFocusedPane?.()
      return true
    case 'pane.toggleFullscreen':
      tabApi?.togglePaneFullscreen?.()
      return true
    case 'pane.focusDirection':
      tabApi?.activatePaneDirection?.(args.direction)
      return true
    case 'pane.toggleGroup':
      api.handleGroupPaneGroup?.()
      return true
    case 'pane.ungroupPane':
      api.handleUngroupPaneGroup?.()
      return true
    case 'pane.leaveGroup':
      api.handleLeavePaneGroup?.()
      return true
    case 'workspace.switch':
      api.switchDesk?.((api.activeDesk ?? 0) + (args.delta ?? 0), 'pointer')
      return true
    case 'lens.step':
      api.stepLens?.(args.delta ?? 1)
      return true
    case 'pin.toggle':
      api.togglePinOpen?.()
      return true
    case 'sidebar.toggle':
      if (args.side === 'both') api.toggleBothSidebars?.()
      else api.toggleSidebar?.(args.side)
      return true
    case 'settings.open':
      api.setSettingsOpen?.(true)
      return true
    case 'commandPalette.toggle':
      api.setCommandPaletteOpen?.(!api.commandPaletteOpen)
      return true
    case 'problems.toggle':
      api.setProblemsOpen?.(!api.problemsOpen)
      return true
    case 'shell.toggleZoom':
      api.toggleShellUiZoom?.()
      return true
    default:
      return false
  }
}

/**
 * Global workbench keyboard router (Escape stack, data-driven chord keymap).
 * Returns true when the event was consumed.
 *
 * @param {KeyboardEvent} ev
 * @param {Record<string, unknown>} api
 */
export function handleShellWindowKeyDown(ev, api) {
  if (api.pendingPaneClose) return false
  const k = shortcutKey(ev)
  if (k === 'Escape' && api.compactShell && (api.leftOpen || api.rightOpen)) {
    ev.preventDefault?.()
    const side = api.leftOpen ? 'left' : 'right'
    api.setLeftOpen(false)
    api.setRightOpen(false)
    api.animateSidebar('left', 0)
    api.animateSidebar('right', 0)
    const t = api.sidebarToggleNodes[side]
    if (t) api.focus(t)
    return true
  }
  if (k === 'Tab' && api.compactShell && (api.leftOpen || api.rightOpen)) {
    ev.preventDefault?.()
    const side = api.leftOpen ? 'left' : 'right'
    const t = api.sidebarToggleNodes[side]
    const n = api.sidebarNodes[side]
    if (api.getActiveNode() === n && t) api.focus(t)
    else if (n) api.focus(n)
    return true
  }
  if (k === 'Escape' && api.pinOpen && api.pinMode === 'modal') {
    ev.preventDefault?.()
    api.closePin()
    return true
  }
  if (api.commandPaletteOpen && k === 'Escape') {
    ev.preventDefault?.()
    api.setCommandPaletteOpen(false)
    return true
  }
  if (api.problemsOpen && k === 'Escape') {
    ev.preventDefault?.()
    api.setProblemsOpen?.(false)
    return true
  }
  if (api.contextMenu && k === 'Escape') {
    ev.preventDefault?.()
    api.setContextMenu(null)
    return true
  }
  if (api.navDrag && k === 'Escape') {
    ev.preventDefault?.()
    api.onNavRowCancel()
    api.setSkipNextNavClick(true)
    setTimeout(() => api.setSkipNextNavClick(false), 0)
    return true
  }
  if (k === 'Escape') {
    const exited = api.pinOpen
      ? api.pinStageApi?.exitPaneFullscreen?.()
      : api.stageApi?.exitPaneFullscreen?.()
    if (exited) {
      ev.preventDefault?.()
      return true
    }
  }

  const chord = eventToChord(ev)
  if (!chord) return false
  const map = resolveKeymap(api.shortcutOverrides)
  const entry = map.byChord[chord]
  if (!entry) return false
  ev.preventDefault?.()
  if (typeof api.runCommand === 'function') {
    api.runCommand(entry.command, entry.args, { origin: 'keyboard', actor: 'user' })
    return true
  }
  return fallbackDispatch(entry, api)
}
