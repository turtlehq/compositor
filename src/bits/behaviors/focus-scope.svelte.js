// FocusScope behavior (Phase 1B §6.1).
// Captures previously focused node on mount, auto-focuses first focusable
// descendant, traps Tab / Shift+Tab inside the scope, and restores focus on unmount.
import { focus, getActiveNode, getFocusableDescendants, onWindowKeyDown } from '#platform';

export function createFocusScope(opts) {
	const previouslyFocused = getActiveNode();
	let active = true;

	const focusFirst = () => {
		if (!active) return;
		const root = opts.getContainer();
		if (!root) return;
		const target = opts.initialFocus?.() ?? getFocusableDescendants(root)[0] ?? root;
		focus(target);
	};

	queueMicrotask(focusFirst);

	const unsub = onWindowKeyDown((ev) => {
		if (!active || ev.key !== 'Tab' || opts.trap === false) return;
		const root = opts.getContainer();
		if (!root) return;
		const items = getFocusableDescendants(root);
		if (items.length === 0) return;

		const cur = getActiveNode();
		const idx = items.indexOf(cur);
		ev.preventDefault();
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
		if (opts.restoreFocus !== false && previouslyFocused) {
			focus(previouslyFocused);
		}
	};
}
