import { findPaneById } from '@turtle.tech/compositor'

/** @typedef {'chrome' | 'body'} FocusBand */

/**
 * @param {string | null | undefined} groupId
 * @param {string} paneId
 */
export function focusBandKey(groupId, paneId) {
  return `${groupId ?? 'ws'}:${paneId}`
}

/**
 * Resolve which pane's tab row keyboard chords should target.
 *
 * @param {{
 *   outerPane: { id: string, config: import('@turtle.tech/compositor').TabGroupConfig } | null,
 *   bandByKey: Record<string, FocusBand>,
 *   groupLayouts: Record<string, import('@turtle.tech/compositor').LayoutConfig>,
 *   nestedFocusByGroup: Record<string, string>,
 *   findPaneNodeById: (node: import('@turtle.tech/compositor').NodeConfig | undefined, id: string) => import('@turtle.tech/compositor').TabGroupConfig | null,
 *   findFirstTabGroup: (node: import('@turtle.tech/compositor').NodeConfig | undefined) => import('@turtle.tech/compositor').TabGroupConfig | null,
 * }} opts
 */
export function resolveTabFocusContext(opts) {
  const {
    outerPane,
    bandByKey,
    groupLayouts,
    nestedFocusByGroup,
    findPaneNodeById,
    findFirstTabGroup,
  } = opts
  if (!outerPane?.config) return null

  const outerBand = bandByKey[focusBandKey(null, outerPane.id)] ?? 'body'
  if (outerBand === 'chrome') {
    return {
      band: 'chrome',
      groupId: null,
      paneId: outerPane.id,
      paneConfig: outerPane.config,
      scope: 'workspace',
    }
  }

  let paneConfig = outerPane.config
  let groupId = null
  let paneId = outerPane.id

  for (let depth = 0; depth < 12; depth++) {
    const activeViewId = paneConfig.tabs[paneConfig.activeTabIndex]
    const gcfg = activeViewId ? groupLayouts[activeViewId] : null
    if (!gcfg?.root) break
    groupId = activeViewId
    const nestedId = nestedFocusByGroup[groupId]
    const inner =
      (nestedId && findPaneNodeById(gcfg.root, nestedId)) ||
      findFirstTabGroup(gcfg.root)
    if (!inner) break
    paneConfig = inner
    paneId = inner.id
    const innerBand = bandByKey[focusBandKey(groupId, paneId)] ?? 'body'
    if (innerBand === 'chrome') {
      return {
        band: 'chrome',
        groupId,
        paneId,
        paneConfig,
        scope: 'group',
      }
    }
  }

  return {
    band: 'body',
    groupId,
    paneId,
    paneConfig,
    scope: groupId ? 'group' : 'workspace',
  }
}

/**
 * Apply active tab index on a cloned group or workspace layout.
 *
 * @param {import('@turtle.tech/compositor').LayoutConfig} layout
 * @param {string} paneId
 * @param {number} nextIndex
 */
export function setPaneActiveTabIndex(layout, paneId, nextIndex) {
  if (!layout?.root) return layout
  const pane = findPaneById(layout.root, paneId)
  if (!pane) return layout
  pane.activeTabIndex = nextIndex
  return layout
}