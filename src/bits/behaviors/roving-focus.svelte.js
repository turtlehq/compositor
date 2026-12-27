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
	 */
	constructor(opts = {}) {
		this.orientation = opts.orientation ?? 'horizontal';
		this.loop = opts.loop ?? true;
		this.typeahead = opts.typeahead ?? true;
		this.onActivate = opts.onActivate ?? null;
		this.items = [];
		this._typeBuffer = '';
		this._typeTimer = null;
	}

	register(id, getNode, opts = {}) {
		const entry = { id, getNode, disabled: () => Boolean(opts.disabled?.()), label: () => String(opts.label?.() ?? id) };
		this.items.push(entry);
		if (this.activeId === null && !entry.disabled()) {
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
					if (this.activeId === id) this.activeId = this.getEnabled()[0]?.id ?? null;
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
			focus(node);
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
		const curIdx = Math.max(0, enabled.findIndex((i) => i.id === this.activeId));

		if (isNext) {
			ev.preventDefault();
			const next = curIdx + 1 < enabled.length ? curIdx + 1 : (loop ? 0 : curIdx);
			this.focusItem(enabled[next]);
			return true;
		}
		if (isPrev) {
			ev.preventDefault();
			const prev = curIdx - 1 >= 0 ? curIdx - 1 : (loop ? enabled.length - 1 : curIdx);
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
		// Single-character typeahead
		if (this.typeahead && ev.key && ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
			this._typeBuffer += ev.key.toLowerCase();
			clearTimeout(this._typeTimer);
			this._typeTimer = setTimeout(() => { this._typeBuffer = ''; }, 450);
			const match = enabled.find((i) => i.label().toLowerCase().startsWith(this._typeBuffer));
			if (match) {
				this.focusItem(match);
				return true;
			}
		}
		return false;
	}
}
