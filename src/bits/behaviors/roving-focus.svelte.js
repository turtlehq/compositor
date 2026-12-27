// RovingFocus behavior (Phase 1B §6.1).
// Manages a single active tabindex="0" item across a horizontal/vertical group
// with Arrow keys, Home/End, wrap-around loop, typeahead, and scrollIntoView.
import { untrack } from 'svelte';
import { focus, scrollIntoView } from '#platform';

/** Where a node is: its place in its parent, that one's in its own, and so on. */
function pathTo(node) {
	const path = [];
	for (let at = node; at?.parent; at = at.parent) path.unshift(at.parent.children?.indexOf(at) ?? -1);
	return path;
}

function byPath(a, b) {
	for (let i = 0; i < Math.min(a.path.length, b.path.length); i++) {
		if (a.path[i] !== b.path[i]) return a.path[i] - b.path[i];
	}
	return a.path.length - b.path.length;
}

/** An option may be a function, to follow a component's props. */
const read = (option) => (typeof option === 'function' ? option() : option);

export class RovingFocus {
	activeId = $state(null);

	/**
	 * @param {object} [opts]
	 * @param {string | (() => string)} [opts.orientation] 'horizontal', 'vertical' or 'both'
	 * @param {boolean | (() => boolean)} [opts.loop]
	 * @param {boolean} [opts.typeahead] letters go to the item that starts with them
	 * @param {(id: string) => void} [opts.onActivate] an item was reached by key
	 * @param {boolean} [opts.auto] the first item is active from the start. A menu begins with none
	 * @param {boolean} [opts.moveFocus] false where the focus stays in a text field, as in a combobox
	 */
	constructor(opts = {}) {
		this.orientation = opts.orientation ?? 'horizontal';
		this.loop = opts.loop ?? true;
		this.typeahead = opts.typeahead ?? true;
		this.onActivate = opts.onActivate ?? null;
		this.auto = opts.auto ?? true;
		this.moveFocus = opts.moveFocus ?? true;
		this.items = [];
		this._typeBuffer = '';
		this._typeTimer = null;
	}

	register(id, getNode, opts = {}) {
		const entry = { id, getNode, disabled: () => Boolean(opts.disabled?.()), label: () => String(opts.label?.() ?? id) };
		this.items.push(entry);
		if (this.auto && this.activeId === null && !entry.disabled()) {
			this.activeId = id;
		}
		return () => {
			const idx = this.items.indexOf(entry);
			if (idx >= 0) this.items.splice(idx, 1);
		};
	}

	/**
	 * An attachment that registers an element, again if its id changes. When the item that
	 * Tab stops at goes away, the first one left takes over.
	 * @param {() => string} getId
	 */
	item(getId, opts) {
		return (node) => {
			const id = getId();
			const off = untrack(() => this.register(id, () => node, opts));
			return () => {
				off();
				untrack(() => {
					if (this.activeId === id) this.activeId = (this.auto && this.getEnabled()[0]?.id) || null;
				});
			};
		};
	}

	/** In the order they are on the page, whatever order they were made in. */
	getEnabled() {
		const enabled = this.items.filter((i) => !i.disabled());
		const placed = enabled.map((item) => ({ item, path: pathTo(item.getNode?.()) }));
		return placed.sort(byPath).map(({ item }) => item);
	}

	focusItem(entry) {
		if (!entry) return;
		this.activeId = entry.id;
		const node = entry.getNode?.();
		if (node) {
			if (this.moveFocus) focus(node);
			scrollIntoView(node);
		}
		if (this.onActivate) this.onActivate(entry.id);
	}

	handleKeyDown(ev) {
		const enabled = this.getEnabled();
		if (enabled.length === 0) return false;

		const orientation = read(this.orientation);
		const loop = read(this.loop);
		const isNext = (ev.key === 'ArrowRight' && orientation !== 'vertical') || (ev.key === 'ArrowDown' && orientation !== 'horizontal');
		const isPrev = (ev.key === 'ArrowLeft' && orientation !== 'vertical') || (ev.key === 'ArrowUp' && orientation !== 'horizontal');
		const curIdx = enabled.findIndex((i) => i.id === this.activeId);

		if (isNext || isPrev || ev.key === 'Home' || ev.key === 'End') this.forgetTyping();
		if (isNext) {
			ev.preventDefault();
			const next = curIdx + 1 < enabled.length ? curIdx + 1 : (loop ? 0 : curIdx);
			this.focusItem(enabled[next]);
			return true;
		}
		if (isPrev) {
			ev.preventDefault();
			const last = enabled.length - 1;
			const prev = curIdx > 0 ? curIdx - 1 : (loop || curIdx < 0 ? last : 0);
			this.focusItem(enabled[prev]);
			return true;
		}
		if (ev.key === 'Home') {
			ev.preventDefault();
			this.focusItem(enabled[0]);
			return true;
		}
		if (ev.key === 'End') {
			ev.preventDefault();
			this.focusItem(enabled[enabled.length - 1]);
			return true;
		}
		if (this.typeahead && ev.key?.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) return this.typeTo(ev, enabled);
		return false;
	}

	forgetTyping() {
		clearTimeout(this._typeTimer);
		this._typeBuffer = '';
	}

	/** Letters go to the item that starts with them; the same one again, to the next such item. */
	typeTo(ev, enabled) {
		// A space is part of a name only once one was begun. Otherwise it presses the item.
		if (ev.key === ' ') {
			if (!this._typeBuffer) return false;
			ev.preventDefault();
		}
		this._typeBuffer += ev.key.toLowerCase();
		clearTimeout(this._typeTimer);
		this._typeTimer = setTimeout(() => { this._typeBuffer = ''; }, 450);
		const again = this._typeBuffer.length > 1 && [...this._typeBuffer].every((c) => c === this._typeBuffer[0]);
		const from = again ? enabled.findIndex((i) => i.id === this.activeId) + 1 : 0;
		const starts = (i) => i.label().trim().toLowerCase().startsWith(again ? this._typeBuffer[0] : this._typeBuffer);
		const match = [...enabled.slice(from), ...enabled.slice(0, from)].find(starts);
		if (!match) return ev.key === ' ';
		this.focusItem(match);
		return true;
	}
}
