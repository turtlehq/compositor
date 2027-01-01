// Shared pane/tab action controller for Stage.svelte and GroupContent.svelte.
// Eliminates duplicate activateTab / togglePaneFullscreenForView / handleSplitFromView /
// captureBefore definitions across the outer and nested group renderers.

export function createPaneActions(deps) {
  function captureBefore(cause = 'pointer') {
    deps.setPendingBefore(deps.snapshot(cause))
  }

  function activateTab(target, idx, cause = 'pointer') {
    deps.onFocus?.(target)
    if (deps.getActiveIndex(target) === idx) return
    deps.haptic?.('detent')
    deps.beforeActivate?.(target, idx, cause, captureBefore)
    deps.commitActiveTab(target, idx)
  }

  function togglePaneFullscreenForView(viewId) {
    const cfg = deps.getConfig()
    if (!cfg?.root || !viewId) return
    deps.beforeFullscreen?.(captureBefore)
    deps.commitConfig(deps.toggleMaximized(cfg, viewId, 'pane'))
  }

  function handleSplitFromView(viewId, direction) {
    deps.performSplit(viewId, direction, captureBefore)
  }

  return {
    captureBefore,
    activateTab,
    togglePaneFullscreenForView,
    handleSplitFromView
  }
}
