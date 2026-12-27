// DismissableLayer behavior (Phase 1B §6.1).
// Maintains a global LIFO stack of open layers; Escape or outside pointerdown
// dismisses only the topmost layer. As in Bits UI, one can be told to 'close', 'ignore',
// 'defer-otherwise-close' or 'defer-otherwise-ignore'.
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

/**
 * Which layer an Escape or a press is for: the last one opened, past those that `defer`,
 * such as a tooltip. With nothing but those, the first.
 */
function layerFor(behavior) {
	for (let i = stack.length - 1; i >= 0; i--) if (!stack[i][behavior].startsWith('defer')) return stack[i];
	return stack[0];
}

function ensureGlobalListeners() {
	if (!unsubKey) {
		unsubKey = onWindowKeyDown((ev) => {
			if (ev.key !== 'Escape' || stack.length === 0) return;
			const top = layerFor('escapeKeydownBehavior');
			if (top.escapeKeydownBehavior.endsWith('ignore')) return;
			top.onDismiss(ev);
			ev.preventDefault();
		});
	}
	if (!unsubPtr) {
		unsubPtr = onWindowPointerDown((ev) => {
			if (stack.length === 0) return;
			const top = layerFor('interactOutsideBehavior');
			if (top.interactOutsideBehavior.endsWith('ignore')) return;
			const content = top.getContent();
			if (content && isInside(content, ev)) return;
			const trigger = top.getTrigger?.();
			if (trigger && isInside(trigger, ev)) return;
			if (top.getInside?.().some((node) => node && isInside(node, ev))) return;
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
 * Register a dismissable layer on the global LIFO stack. A press in one of `getInside()`
 * doesn't dismiss it: a submenu gives the menus it came from.
 * Returns a teardown function.
 */
export function registerDismissableLayer(opts) {
	const entry = {
		getContent: opts.getContent,
		getTrigger: opts.getTrigger,
		getInside: opts.getInside,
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
