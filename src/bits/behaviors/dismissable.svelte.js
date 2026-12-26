// DismissableLayer behavior (Phase 1B §6.1).
// Maintains a global LIFO stack of open layers; Escape or outside pointerdown
// dismisses only the topmost layer.
import { contains, getRect, onWindowKeyDown, onWindowPointerDown } from '#platform';

const stack = [];
let unsubKey = null;
let unsubPtr = null;

// In Qt a press is reported for the nearest element that listens, which can be the layer
// behind the panel or the whole window. So where it landed counts too.
function isInside(node, ev) {
	if (contains(node, ev.target)) return true;
	if (!node.item || !(ev.clientX >= 0)) return false;
	const rect = getRect(node);
	return ev.clientX >= rect.x && ev.clientX < rect.x + rect.width && ev.clientY >= rect.y && ev.clientY < rect.y + rect.height;
}

function ensureGlobalListeners() {
	if (!unsubKey) {
		unsubKey = onWindowKeyDown((ev) => {
			if (ev.key !== 'Escape' || stack.length === 0) return;
			const top = stack[stack.length - 1];
			if (top.escapeKeydownBehavior === 'ignore') return;
			ev.preventDefault();
			top.onDismiss(ev);
		});
	}
	if (!unsubPtr) {
		unsubPtr = onWindowPointerDown((ev) => {
			if (stack.length === 0) return;
			const top = stack[stack.length - 1];
			if (top.interactOutsideBehavior === 'ignore') return;
			const content = top.getContent();
			if (content && isInside(content, ev)) return;
			const trigger = top.getTrigger?.();
			if (trigger && isInside(trigger, ev)) return;
			top.onDismiss(ev);
		});
	}
}

function maybeCleanupListeners() {
	if (stack.length === 0) {
		unsubKey?.();
		unsubPtr?.();
		unsubKey = null;
		unsubPtr = null;
	}
}

/**
 * Register a dismissable layer on the global LIFO stack.
 * Returns a teardown function.
 */
export function registerDismissableLayer(opts) {
	const entry = {
		getContent: opts.getContent,
		getTrigger: opts.getTrigger,
		onDismiss: opts.onDismiss,
		escapeKeydownBehavior: opts.escapeKeydownBehavior ?? 'close',
		interactOutsideBehavior: opts.interactOutsideBehavior ?? 'close'
	};
	stack.push(entry);
	ensureGlobalListeners();

	return () => {
		const idx = stack.indexOf(entry);
		if (idx >= 0) stack.splice(idx, 1);
		maybeCleanupListeners();
	};
}

export function getDismissableStackDepth() {
	return stack.length;
}
