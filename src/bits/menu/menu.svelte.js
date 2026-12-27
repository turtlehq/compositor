// What Dropdown menu, Context menu and Menubar share. A submenu is a Menu with a parent.
import { contains, focus, getActiveNode, getRect, pointOf } from '#platform';
import { createContext } from '../context.js';
import { RovingFocus } from '../behaviors/roving-focus.svelte.js';
import { askFirst } from '../popup/popup.svelte.js';

/** The nearest menu around a part. */
export const menuContext = createContext('Menu');
export const checkboxGroupContext = createContext('CheckboxGroup');
export const radioGroupContext = createContext('RadioGroup');
export const groupContext = createContext('Group');

/** How long the pointer may rest on its way to a submenu before what it is over counts. */
const REST_MS = 300;

export class Menu {
	/** The submenu that is open, or was last. */
	sub = null;
	/** Whether a key opened it. Then its first item gets the focus. */
	byKey = false;
	loop = false;
	/** Where the pointer rests since a key was used. Until it moves, what comes to be under it doesn't count. */
	#still = null;
	#leftAt = null; // where the pointer last was on the open submenu's item
	#nearest = 0;
	#restsAt = 0;

	/**
	 * @param {object} opts
	 * @param {import('../popup/popup.svelte.js').Popup} opts.popup
	 * @param {Menu | null} [opts.parent]
	 * @param {(step: 1 | -1) => void} [opts.onSideways] left or right, where that has no other use
	 * @param {() => object | null} [opts.returnTo] what gets the focus back
	 */
	constructor({ popup, parent = null, onSideways, returnTo }) {
		this.popup = popup;
		this.name = popup.name;
		this.parent = parent;
		this.onSideways = onSideways;
		this.returnTo = returnTo ?? (() => popup.trigger);
		this.roving = new RovingFocus({ orientation: 'vertical', loop: () => this.loop, auto: false });
		$effect(() => {
			if (popup.open) {
				if (parent) parent.sub = this;
				return;
			}
			this.roving.activeId = null;
			this.sub?.popup.close();
		});
	}

	get root() {
		return this.parent ? this.parent.root : this;
	}

	/** Its panel, and those of its submenus, also while they are leaving. */
	panels() {
		const own = this.popup.content ? [this.popup.content] : [];
		return this.sub ? own.concat(this.sub.panels()) : own;
	}

	/** The panels it was opened from. */
	parentPanels() {
		return this.parent ? this.parent.parentPanels().concat(this.parent.popup.content) : [];
	}

	open(byKey) {
		this.byKey = byKey;
		this.rest(byKey);
		this.popup.setOpen(true);
	}

	/** Gives the focus back, unless it already went somewhere else. */
	giveBack(onCloseAutoFocus) {
		const active = getActiveNode();
		if (active && !this.panels().some((panel) => contains(panel, active))) return;
		if (askFirst(onCloseAutoFocus)) focus(this.returnTo(), { preventScroll: true });
	}

	focusFirst() {
		this.roving.focusItem(this.roving.getEnabled()[0]);
	}

	// ── the pointer ──────────────────────────────────────────────

	rest(on) {
		this.#still = on ? {} : null;
	}

	#moved(at) {
		const last = this.#still;
		if (!last) return true;
		if (last.x === undefined) this.#still = at;
		else if (last.x !== at.x || last.y !== at.y) this.#still = null;
		return !this.#still;
	}

	/** The pointer is over an item. */
	point(id, node, event) {
		if (event.pointerType === 'touch' || !this.popup.open) return false;
		const at = pointOf(event);
		if (!this.#moved(at)) return false;
		if (this.sub?.popup.open) {
			if (this.sub.itemId === id) {
				this.#leftAt = at;
				this.#nearest = Infinity;
			} else if (this.#onTheWay(at)) return false;
			else this.sub.popup.close();
		}
		if (this.roving.activeId === id) return true;
		this.roving.activeId = id;
		focus(node, { preventScroll: true });
		return true;
	}

	/** The pointer left an item. One whose submenu is open stays marked. */
	leave(id) {
		if (!this.popup.open || this.#still || this.roving.activeId !== id) return;
		if (this.sub?.popup.open && this.sub.itemId === id) return;
		this.roving.activeId = null;
		if (this.popup.content) focus(this.popup.content, { preventScroll: true });
	}

	/**
	 * Whether the pointer is crossing other items to reach the open submenu: inside the
	 * triangle from where it left to that panel's near side, and still getting closer.
	 */
	#onTheWay(at) {
		const from = this.#leftAt;
		const panel = this.sub.popup.content;
		if (!from || !panel) return false;
		const rect = getRect(panel);
		const near = rect.x >= from.x ? rect.x : rect.x + rect.width;
		const way = (at.x - from.x) / (near - from.x || 1);
		if (way <= 0 || way > 1) return false;
		const top = from.y + (rect.y - 8 - from.y) * way;
		const bottom = from.y + (rect.y + rect.height + 8 - from.y) * way;
		if (at.y < top || at.y > bottom) return false;
		const left = Math.abs(near - at.x);
		if (left < this.#nearest) {
			this.#nearest = left;
			this.#restsAt = Date.now() + REST_MS;
		}
		return Date.now() < this.#restsAt;
	}

	// ── the keyboard ─────────────────────────────────────────────

	onKeyDown(event) {
		// Escape is for the panel. In Qt a submenu's keys come through here too.
		if (event.defaultPrevented || event.key === 'Escape') return;
		if (this.sub?.panels().some((panel) => contains(panel, event.target))) return;
		if (event.key === 'Tab') {
			// The browser and Qt then move on from what opened it.
			const { root } = this;
			root.popup.close();
			focus(root.returnTo(), { preventScroll: true });
			return;
		}
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.key === 'ArrowLeft' && this.parent) {
			this.popup.close();
			focus(this.popup.trigger, { preventScroll: true });
		} else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && this.root.onSideways) {
			this.root.onSideways(event.key === 'ArrowRight' ? 1 : -1);
		} else if (!this.roving.handleKeyDown(event)) return;
		this.rest(true);
		event.preventDefault();
		event.stopPropagation();
	}
}
