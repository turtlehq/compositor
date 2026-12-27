import {
	createLayoutHandle as createLayoutHandleCore,
	type LayoutHandle,
	type LayoutHandleDeps
} from './core/operations.ts';
import type { Id } from './core/types.ts';

export {
	activateTabInLayout,
	addPaneToLayout,
	canSplitTabGroup,
	collectTabViewIds,
	FIBONACCI_MAJOR_RATIO,
	FIBONACCI_MINOR_RATIO,
	fibonacciPaneDirection,
	fibonacciSplitPointForDirection,
	findFirstTabGroup,
	findTabGroupForViewId,
	flattenTabNavigationOrder,
	focusAdjacentPaneInLayout,
	getNodeDepth,
	GROUP_VIEW_PREFIX,
	insertViewAfterInLayout,
	isGroupViewId,
	isMaximizedForView,
	type LayoutHandle,
	type LayoutHandleDeps,
	type LayoutOperationOptions,
	type LayoutScope,
	moveActiveTabInLayout,
	nodeContainsViewId,
	nudgeActivePaneSizeInLayout,
	PANE_KEYBOARD_NUDGE_STEP,
	type PaneDirection,
	paneMidpoint,
	type PaneSizeAxis,
	primaryActiveTabId,
	removeViewFromLayout,
	resolveLayoutScopeForView,
	selectAdjacentTabDrillingGroups,
	type SelectAdjacentTabDrillingResult,
	selectAdjacentTabInLayout,
	splitFibonacciNewPaneInLayout,
	splitNewPaneInLayout,
	splitViewInLayout,
	tabGroupContainsActiveView,
	type TabNavLeaf,
	toggleMaximizedView,
	toGroupId,
	toGroupViewId,
	viewsShareTabGroup,
	wrapViewInGroupInLayout
} from './core/operations.ts';

/** Move keyboard focus to a view’s tab (or pane chrome) after selection changes. */
export function focusViewTab(id: Id) {
	if (typeof document === 'undefined') return;
	requestAnimationFrame(() => {
		const tab = document.querySelector(`[data-view-id="${CSS.escape(id)}"]`);
		if (tab instanceof HTMLElement) tab.focus({ preventScroll: true });
	});
}

/**
 * Build a {@link LayoutHandle} over a layout's config accessors. Intended to be
 * registered with a shortcut root so global actions can drive the active pane.
 */
export function createLayoutHandle(deps: LayoutHandleDeps): LayoutHandle {
	return createLayoutHandleCore({
		...deps,
		focusView: deps.focusView ?? focusViewTab
	});
}
