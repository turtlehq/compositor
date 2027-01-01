// Pure QV4-safe layout mutation helpers for pointer drag-and-drop & group close.
// Zero DOM, CSS, or Svelte imports; relies solely on horizon-core primitives.
import {
	buildNodeParentMap,
	cloneConfig,
	ensureTabGroupIds,
	findTabGroupForViewId,
	simplifyTabGroup
} from '../../src/vendor/horizon-core.js';

function findPaneById(node, paneId) {
	if (!node) return null;
	if ('tabs' in node) {
		return node.id === paneId ? node : null;
	}
	for (let i = 0; i < node.views.length; i++) {
		const hit = findPaneById(node.views[i], paneId);
		if (hit) return hit;
	}
	return null;
}

/**
 * Remove an entire tab group (`paneId`) from `config`, collapsing empty splits.
 * Returns `{ config: next, removedViewIds }`.
 */
export function removePaneFromLayout(config, paneId) {
	if (!config || !config.root) return { config, removedViewIds: [] };
	const next = cloneConfig(config);
	const pane = findPaneById(next.root, paneId);
	if (!pane) return { config, removedViewIds: [] };
	const removedViewIds = pane.tabs.slice();
	pane.tabs = [];
	const parentMap = buildNodeParentMap(next.root);
	simplifyTabGroup(pane, parentMap, next);
	if (next.maximizedView && removedViewIds.indexOf(next.maximizedView) >= 0) {
		delete next.maximizedView;
		delete next.maximizeMode;
	}
	ensureTabGroupIds(next);
	return { config: next, removedViewIds };
}

/**
 * Commit a pointer drag (single tab or whole group) onto a `DropHoverResult`
 * produced by `computeDropHover()` in horizon-core.
 *
 * Returns `{ config: next, changed: boolean, activeViewId: string }`.
 */
export function commitPointerDrop(config, drag, hover) {
	if (!config || !config.root || !drag || !hover || hover.blocked) {
		return { config, changed: false, activeViewId: drag ? drag.activeTabId : '' };
	}

	const dragTabIds = drag.tabIds.slice();
	if (dragTabIds.length === 0) {
		return { config, changed: false, activeViewId: drag.activeTabId };
	}

	const targetPaneId = hover.pane.id;

	// Case 1: Reorder inside the same pane's tab strip
	if (hover.kind === 'tabbar' && drag.sourcePaneId === targetPaneId) {
		if (drag.mode === 'group' || dragTabIds.length > 1) {
			return { config, changed: false, activeViewId: drag.activeTabId };
		}
		const next = cloneConfig(config);
		const pane = findPaneById(next.root, targetPaneId);
		if (!pane) return { config, changed: false, activeViewId: drag.activeTabId };
		const movingId = dragTabIds[0];
		const oldIndex = pane.tabs.indexOf(movingId);
		if (oldIndex < 0) return { config, changed: false, activeViewId: movingId };
		let insertAt = hover.tabIndex;
		if (insertAt > oldIndex) insertAt -= 1;
		if (insertAt === oldIndex) {
			return { config, changed: false, activeViewId: movingId };
		}
		const tabs = pane.tabs.slice();
		tabs.splice(oldIndex, 1);
		const clamped = Math.max(0, Math.min(tabs.length, insertAt));
		tabs.splice(clamped, 0, movingId);
		pane.tabs = tabs;
		pane.activeTabIndex = clamped;
		ensureTabGroupIds(next);
		return { config: next, changed: true, activeViewId: movingId };
	}

	// Dropping a pane onto itself (center or side when dragging the whole group) is a no-op
	if (
		drag.sourcePaneId === targetPaneId &&
		(hover.kind === 'center' || drag.mode === 'group')
	) {
		return { config, changed: false, activeViewId: drag.activeTabId };
	}

	const next = cloneConfig(config);
	const sourcePane = findPaneById(next.root, drag.sourcePaneId) || findTabGroupForViewId(next.root, dragTabIds[0]);
	const targetPane = findPaneById(next.root, targetPaneId);
	if (!sourcePane || !targetPane) {
		return { config, changed: false, activeViewId: drag.activeTabId };
	}

	// If splitting the same pane with a single tab out of a single-tab pane, no-op
	if (sourcePane === targetPane && sourcePane.tabs.length <= dragTabIds.length) {
		return { config, changed: false, activeViewId: drag.activeTabId };
	}

	// Remove dragged tabs from source pane
	const remaining = [];
	for (let i = 0; i < sourcePane.tabs.length; i++) {
		if (dragTabIds.indexOf(sourcePane.tabs[i]) < 0) {
			remaining.push(sourcePane.tabs[i]);
		}
	}
	sourcePane.tabs = remaining;
	if (sourcePane.tabs.length > 0) {
		sourcePane.activeTabIndex = Math.max(0, Math.min(sourcePane.activeTabIndex, sourcePane.tabs.length - 1));
	}

	// Place dragged tabs at destination BEFORE collapsing empty source (so targetPane stays valid)
	const activeOffset = Math.max(0, dragTabIds.indexOf(drag.activeTabId));

	if (hover.kind === 'tabbar' || hover.kind === 'center') {
		const tabs = targetPane.tabs.slice();
		const insertAt =
			hover.kind === 'tabbar'
				? Math.max(0, Math.min(tabs.length, hover.tabIndex))
				: tabs.length;
		for (let i = 0; i < dragTabIds.length; i++) {
			tabs.splice(insertAt + i, 0, dragTabIds[i]);
		}
		targetPane.tabs = tabs;
		targetPane.activeTabIndex = insertAt + activeOffset;
	} else if (hover.kind === 'side' && hover.side) {
		const side = hover.side;
		const splitDirection = side === 'left' || side === 'right' ? 'horizontal' : 'vertical';
		const placeBefore = side === 'left' || side === 'top';
		const newPane = {
			id: 'pane-drop-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
			tabs: dragTabIds,
			activeTabIndex: activeOffset
		};
		const parentMap = buildNodeParentMap(next.root);
		const parentEntry = parentMap.get(targetPane);
		if (parentEntry && parentEntry.parent.direction === splitDirection) {
			// Insert as sibling inside the existing same-axis split
			const split = parentEntry.parent;
			const idx = parentEntry.index;
			const prevSp = idx === 0 ? 0 : split.splitPoints[idx - 1];
			const nextSp = idx === split.views.length - 1 ? 1 : split.splitPoints[idx];
			const mid = Number(((prevSp + nextSp) / 2).toFixed(4));
			const insertIdx = placeBefore ? idx : idx + 1;
			split.views.splice(insertIdx, 0, newPane);
			split.splitPoints.splice(idx, 0, mid);
		} else {
			// Wrap targetPane in a new 2-way split (preserving targetPane.id for Mount: 1!)
			const split = {
				direction: splitDirection,
				views: placeBefore ? [newPane, targetPane] : [targetPane, newPane],
				splitPoints: [0.5]
			};
			if (parentEntry) {
				parentEntry.parent.views[parentEntry.index] = split;
			} else {
				next.root = split;
			}
		}
	}

	// Collapse empty source pane if all its tabs moved out
	if (sourcePane.tabs.length === 0) {
		const parentMap = buildNodeParentMap(next.root);
		simplifyTabGroup(sourcePane, parentMap, next);
	}

	ensureTabGroupIds(next);
	return { config: next, changed: true, activeViewId: drag.activeTabId };
}
