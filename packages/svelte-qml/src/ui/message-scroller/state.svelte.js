import { getScroll, scrollIntoView, setScroll } from '#platform';
import { followEnd } from './follow.js';

export function createMessageScrollerState({ autoScroll = false } = {}) {
	let viewportNode = $state(null);
	let followCleanup = null;
	let jumpVisible = $state(false);

	function setViewport(node) {
		followCleanup?.();
		viewportNode = node;
		if (!node) return;
		if (autoScroll) followCleanup = followEnd(node);
	}

	function scrollToEnd() {
		if (!viewportNode) return;
		const s = getScroll(viewportNode);
		setScroll(viewportNode, s.max);
		jumpVisible = false;
	}

	function scrollToItem(itemNode) {
		if (!itemNode) return;
		scrollIntoView(itemNode);
	}

	function markUserScrolled() {
		if (!viewportNode) return;
		const s = getScroll(viewportNode);
		jumpVisible = s.max - s.y > 48;
	}

	return {
		get viewportNode() {
			return viewportNode;
		},
		setViewport,
		scrollToEnd,
		scrollToItem,
		markUserScrolled,
		get jumpVisible() {
			return jumpVisible;
		},
		autoScroll,
	};
}