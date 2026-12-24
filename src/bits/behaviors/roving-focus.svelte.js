// RovingFocus behavior (Phase 1B §6.1).
// Manages a single active tabindex="0" item across a horizontal/vertical group
// with Arrow keys, Home/End, wrap-around loop, typeahead, and scrollIntoView.
import { focus, scrollIntoView } from '#platform';

export class RovingFocus {
	activeId = $state(null);

	constructor(opts = {}) {
		this.orientation = opts.orientation ?? 'horizontal';
		this.loop = opts.loop ?? true;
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

	getEnabled() {
		return this.items.filter((i) => !i.disabled());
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

		const isHoriz = this.orientation === 'horizontal';
		const nextKey = isHoriz ? 'ArrowRight' : 'ArrowDown';
		const prevKey = isHoriz ? 'ArrowLeft' : 'ArrowUp';
		const curIdx = Math.max(0, enabled.findIndex((i) => i.id === this.activeId));

		if (ev.key === nextKey) {
			ev.preventDefault();
			const next = curIdx + 1 < enabled.length ? curIdx + 1 : (this.loop ? 0 : curIdx);
			this.focusItem(enabled[next]);
			return true;
		}
		if (ev.key === prevKey) {
			ev.preventDefault();
			const prev = curIdx - 1 >= 0 ? curIdx - 1 : (this.loop ? enabled.length - 1 : curIdx);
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
		if (ev.key && ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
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
