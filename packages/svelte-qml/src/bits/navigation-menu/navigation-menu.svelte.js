// A row of links, and of buttons that show a panel of links. The pointer opens a panel by
// resting on its button; the next one then opens sooner, and slides in from its side.
import { untrack } from 'svelte';
import { focus, getActiveNode, contains } from '#platform';
import { createContext } from '../context.js';
import { RovingFocus } from '../behaviors/roving-focus.svelte.js';

export const navigationContext = createContext('NavigationMenu');
export const navigationItemContext = createContext('NavigationMenu.Item');

/** Time to get to another button, or into the panel. */
const MOVING = 150;

export class NavigationMenu {
	list = $state.raw(null);
	/** The items there are: `{ value, openOnHover, trigger, panel, motion }`. */
	items = $state.raw([]);
	/** Panels go in the Viewport, if there is one, and otherwise beside their button. */
	viewport = $state.raw(false);
	#timer = null;
	#closedAt = 0;
	#last = '';

	/**
	 * To be made while a component starts, as it has effects.
	 * @param {object} opts
	 * @param {() => string} opts.value of the item that is open, or ''
	 * @param {(value: string) => void} opts.setValue
	 * @param {() => string} opts.orientation
	 * @param {() => number} [opts.delay] before the first one opens
	 * @param {() => number} [opts.skipDelay] how long after closing the next opens at once
	 * @param {NavigationMenu | null} [opts.parent] of a menu in a panel
	 */
	constructor({ value, setValue, orientation, delay = () => 0, skipDelay = () => 0, parent = null }) {
		this.read = value;
		this.setValue = setValue;
		this.orientation = orientation;
		this.delay = delay;
		this.skipDelay = skipDelay;
		this.parent = parent;
		this.top = parent ? parent.top : this;
		this.roving = new RovingFocus({ orientation, loop: false, auto: false, typeahead: false });
		$effect.pre(() => {
			const now = value();
			untrack(() => this.#turn(now));
		});
		$effect(() => () => clearTimeout(this.#timer));
	}

	get value() {
		return this.read();
	}
	item(value) {
		return this.items.find((item) => item.value === value);
	}

	/** Which way the panels move, from the order of their buttons. */
	#turn(now) {
		const before = this.#last;
		if (now === before) return;
		this.#last = now;
		if (!now) this.#closedAt = Date.now();
		const order = this.roving.getEnabled().map((entry) => entry.id);
		const from = order.indexOf(before);
		const to = order.indexOf(now);
		const both = from >= 0 && to >= 0;
		const next = this.item(now);
		const last = this.item(before);
		if (next) next.motion = both ? (to > from ? 'from-end' : 'from-start') : undefined;
		if (last) last.motion = both ? (to > from ? 'to-start' : 'to-end') : undefined;
	}

	set(value) {
		clearTimeout(this.#timer);
		if (value !== this.value) this.setValue(value);
	}
	#later(value, ms) {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.set(value), ms);
	}

	// ── the pointer ──────────────────────────────────────────────

	enter(value) {
		if (value === this.value) return this.stay();
		if (this.parent) return this.set(value);
		const soon = Date.now() - this.#closedAt < this.skipDelay();
		this.#later(value, this.value ? MOVING : soon ? 0 : this.delay());
	}
	stay() {
		clearTimeout(this.#timer);
	}
	leave() {
		if (this.parent) return;
		clearTimeout(this.#timer);
		if (this.value && this.item(this.value)?.openOnHover !== false) this.#later('', MOVING);
	}

	// ── closing and the focus ────────────────────────────────────

	/** The focus goes back to the button, if it was in the panel. */
	dismiss() {
		const item = this.item(this.value);
		const at = getActiveNode();
		if (item?.trigger && at && item.content && contains(item.content, at)) focus(item.trigger);
		this.set('');
	}
	/** The button or link after an item's, or none. */
	after(value) {
		const all = this.roving.getEnabled();
		const at = all.findIndex((entry) => entry.id === value);
		return at < 0 ? null : all[at + 1]?.getNode() ?? null;
	}
}
