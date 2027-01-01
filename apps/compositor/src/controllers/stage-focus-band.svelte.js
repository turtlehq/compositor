import { cloneConfig } from '@turtle.tech/compositor'
import { focusBandKey, resolveTabFocusContext, setPaneActiveTabIndex } from '../layout/focus-context.js'

/**
 * Chrome vs body activation bands for outer + nested panes.
 *
 * @param {{
 *   getOuterPane: () => { id: string, config: import('@turtle.tech/compositor').TabGroupConfig } | null,
 *   getGroupLayouts: () => Record<string, import('@turtle.tech/compositor').LayoutConfig>,
 *   getNestedFocus: () => Record<string, string>,
 *   findPaneNodeById: (node: import('@turtle.tech/compositor').NodeConfig | undefined, id: string) => import('@turtle.tech/compositor').TabGroupConfig | null,
 *   findFirstTabGroup: (node: import('@turtle.tech/compositor').NodeConfig | undefined) => import('@turtle.tech/compositor').TabGroupConfig | null,
 *   captureBefore: (cause?: string) => void,
 *   activateTab: (paneConfig: import('@turtle.tech/compositor').TabGroupConfig, idx: number, cause?: string) => void,
 *   onGroupConfigChange: ((groupId: string, cfg: import('@turtle.tech/compositor').LayoutConfig) => void) | undefined,
 *   setGroupFocus: (groupId: string, paneId: string) => void,
 * }} deps
 */
export function createStageFocusBand(deps) {
  let focusBandByKey = $state({})

  function setFocusBand(groupId, paneId, band) {
    const key = focusBandKey(groupId, paneId)
    if (focusBandByKey[key] === band) return
    focusBandByKey = { ...focusBandByKey, [key]: band }
  }

  function tabFocusContext() {
    return resolveTabFocusContext({
      outerPane: deps.getOuterPane(),
      bandByKey: focusBandByKey,
      groupLayouts: deps.getGroupLayouts(),
      nestedFocusByGroup: deps.getNestedFocus(),
      findPaneNodeById: deps.findPaneNodeById,
      findFirstTabGroup: deps.findFirstTabGroup,
    })
  }

  function applyContextTabIndex(ctx, nextIndex, cause = 'keyboard') {
    if (!ctx?.paneConfig) return
    const len = ctx.paneConfig.tabs.length
    if (len < 2) return
    const idx = ((nextIndex % len) + len) % len
    if (ctx.scope === 'group' && ctx.groupId) {
      const gcfg = deps.getGroupLayouts()[ctx.groupId]
      if (!gcfg?.root) return
      deps.captureBefore(cause === 'keyboard' ? 'keyboard' : 'pointer')
      const nextG = cloneConfig(gcfg)
      setPaneActiveTabIndex(nextG, ctx.paneId, idx)
      deps.onGroupConfigChange?.(ctx.groupId, nextG)
      deps.setGroupFocus(ctx.groupId, ctx.paneId)
      return
    }
    const pane = deps.getOuterPane()
    if (pane && pane.id === ctx.paneId) deps.activateTab(pane.config, idx, cause)
  }

  return { setFocusBand, tabFocusContext, applyContextTabIndex }
}