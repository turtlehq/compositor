// FocusScope behavior (Phase 1B §6.1).
// Captures previously focused node on mount, auto-focuses first focusable
// descendant, traps Tab / Shift+Tab inside the scope, and restores focus on unmount.
// Of several scopes, only the last one opened traps.
import { focus, getActiveNode, getFocusableDescendants, onWindowKeyDown } from '#platform';

const trapping = [];

/**
 * @param {object} opts
 * @param {() => object | null} opts.getContainer
 * @param {boolean} [opts.trap] false lets Tab leave
 * @param {() => object | null} [opts.initialFocus] in place of the first that takes the focus
 * @param {boolean} [opts.restoreFocus] false leaves the focus where it is at the end
 * @param {() => boolean} [opts.onOpen] asked before it takes the focus: false leaves it
 * @param {() => boolean} [opts.onClose] asked before it gives the focus back: false leaves it
 */
export function createFocusScope(opts) {
	if (opts.trap !== false) trapping.push(opts);
	const previouslyFocused = getActiveNode();
	let active = true;

	const focusFirst = () => {
		if (!active) return;
		const root = opts.getContainer();
		if (!root || opts.onOpen?.() === false) return;
		const target = opts.initialFocus?.() ?? getFocusableDescendants(root)[0] ?? root;
		focus(target);
	};

	queueMicrotask(focusFirst);

	const unsub = onWindowKeyDown((ev) => {
		if (!active || ev.key !== 'Tab' || trapping[trapping.length - 1] !== opts) return;
		const root = opts.getContainer();
		if (!root) return;
		const items = getFocusableDescendants(root);
		ev.preventDefault();
		if (items.length === 0) return;

		const cur = getActiveNode();
		const idx = items.indexOf(cur);
		if (ev.shiftKey) {
			const prev = idx <= 0 ? items[items.length - 1] : items[idx - 1];
			focus(prev);
		} else {
			const next = idx < 0 || idx >= items.length - 1 ? items[0] : items[idx + 1];
			focus(next);
		}
	});

	return () => {
		active = false;
		unsub();
		const at = trapping.indexOf(opts);
		if (at >= 0) trapping.splice(at, 1);
		if (opts.onClose?.() !== false && opts.restoreFocus !== false && previouslyFocused) {
			focus(previouslyFocused);
		}
	};
}
