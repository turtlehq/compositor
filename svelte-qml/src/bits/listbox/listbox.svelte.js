// What Select and Combobox share: a list to choose from, while the focus stays on what
// opened it. The item that Enter would choose is marked, and named to screen readers.
import { flushSync } from 'svelte';
import { focus, getScroll, getSize, pointOf, scrollIntoView, textOf } from '#platform';
import { createContext } from '../context.js';
import { RovingFocus } from '../behaviors/roving-focus.svelte.js';

export const listboxContext = createContext('Listbox');

const PAGE = 10;

export class Listbox {
	/** What has the focus: Select's trigger, Combobox's text field. */
	owner = $state.raw(null);
	viewport = $state.raw(null);
	/** How far the viewport is scrolled, and can be. */
	scroll = $state.raw({ y: 0, max: 0 });
	/** What the chosen items are called, for when the list isn't there. */
	#labels = $state.raw({});
	#items = new Map(); // by id: { node, value(), label(), disabled() }
	#still = null; // where the pointer rests since a key was used
	#shownAt = 0; // how far down the list was when it last scrolled to the marked item
	#height = 0;
	#typed = '';
	#typedTimer = null;

	/**
	 * @param {object} opts
	 * @param {import('../popup/popup.svelte.js').Popup} opts.popup
	 * @param {boolean} opts.typing the owner is a text field, which needs most keys itself
	 * @param {object} opts.props the root's `type`, `value`, `items`, `disabled`, `allowDeselect`
	 * @param {(value: string | string[]) => void} opts.setValue
	 * @param {(text: string) => void} [opts.setInput]
	 */
	constructor({ popup, typing, props, setValue, setInput }) {
		this.popup = popup;
		this.name = popup.name;
		this.typing = typing;
		this.props = props;
		this.setValue = setValue;
		this.setInput = setInput;
		this.loop = false;
		this.roving = new RovingFocus({ orientation: 'vertical', loop: () => this.loop, auto: false, moveFocus: false, typeahead: !typing });
		$effect(() => {
			if (popup.open) return;
			this.roving.activeId = null;
			this.roving.forgetTyping();
		});
	}

	get multiple() {
		return this.props.type === 'multiple';
	}
	get values() {
		const { value } = this.props;
		return this.multiple ? value : value === '' || value == null ? [] : [value];
	}
	get activeId() {
		return this.roving.activeId;
	}

	has(value) {
		return this.multiple ? this.props.value.includes(value) : this.props.value === value;
	}

	labelOf(value) {
		return this.props.items.find((item) => item.value === value)?.label || this.#labels[value] || value;
	}

	#learn(value, label) {
		if (label && this.#labels[value] !== label) this.#labels = { ...this.#labels, [value]: label };
	}

	// ── items ────────────────────────────────────────────────────

	add(id, node, item) {
		const label = () => item.label() || textOf(node) || item.value();
		const entry = { ...item, node, label };
		this.#items.set(id, entry);
		// Its text is only now being put in it.
		queueMicrotask(() => {
			if (this.#items.get(id) === entry && this.has(item.value())) this.#learn(item.value(), label());
		});
		return () => this.#items.delete(id);
	}

	choose(id) {
		const item = this.#items.get(id);
		if (!item || item.disabled() || !this.popup.open) return;
		const value = item.value();
		const chosen = this.has(value);
		if (!this.multiple && chosen && !this.props.allowDeselect) return this.popup.close();
		if (!chosen) this.#learn(value, item.label());
		if (this.multiple) this.setValue(chosen ? this.props.value.filter((other) => other !== value) : this.props.value.concat([value]));
		else this.setValue(chosen ? '' : value);
		if (!chosen) this.setInput?.(item.label());
		if (!this.multiple && !chosen) this.popup.close();
	}

	/** The pointer is over an item. */
	point(id, event) {
		if (event.pointerType === 'touch') return;
		const at = pointOf(event);
		const last = this.#still;
		if (last && last.x === undefined) this.#still = at;
		else if (last && (last.x !== at.x || last.y !== at.y)) this.#still = null;
		if (!this.#still) this.roving.activeId = id;
	}

	/** Marks what is chosen, or else the first item. Typing or a key may have marked one already. */
	start() {
		const enabled = this.roving.getEnabled();
		const marked = enabled.find((item) => item.id === this.activeId);
		const chosen = enabled.find((item) => this.has(this.#items.get(item.id)?.value()));
		this.#mark(marked ?? chosen ?? enabled[0]);
	}

	#mark(entry) {
		this.roving.focusItem(entry);
		this.#shownAt = getScroll(this.viewport).y;
	}

	/** One step of the buttons at the ends of a long list. */
	rowHeight() {
		const item = this.#items.get(this.activeId) ?? [...this.#items.values()][0];
		return (item && getSize(item.node).height) || 24;
	}
	readScroll() {
		const next = getScroll(this.viewport);
		if (next.y !== this.scroll.y || next.max !== this.scroll.max) this.scroll = next;
		// The buttons at its ends come and go, and take room from it. The marked item stays
		// in view, unless someone scrolled since.
		const { height } = getSize(this.viewport);
		if (height === this.#height) return;
		this.#height = height;
		const item = this.#items.get(this.activeId);
		if (!item || next.y !== this.#shownAt) return;
		scrollIntoView(item.node);
		this.#shownAt = getScroll(this.viewport).y;
	}

	// ── opening ──────────────────────────────────────────────────

	open() {
		if (this.props.disabled) return;
		focus(this.owner, { preventScroll: true });
		this.#still = {};
		this.popup.setOpen(true);
	}
	toggle() {
		if (this.popup.open) this.popup.close();
		else this.open();
		focus(this.owner, { preventScroll: true });
	}

	// ── typing and keys ──────────────────────────────────────────

	input(text) {
		this.setInput(text);
		if (!this.popup.open) this.open();
		// The app has filtered the items by then. Not tick(): it may take until after the next key.
		queueMicrotask(() => {
			flushSync();
			this.#mark(this.roving.getEnabled()[0]);
		});
	}

	/** On a closed Select, letters choose. It needs `items` for that, as there is no list yet. */
	#typeWhileClosed(event) {
		const { key } = event;
		if (this.typing || this.multiple || key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
		this.#typed += key.toLowerCase();
		clearTimeout(this.#typedTimer);
		this.#typedTimer = setTimeout(() => (this.#typed = ''), 450);
		const hit = this.props.items.find((item) => !item.disabled && item.label.toLowerCase().startsWith(this.#typed));
		if (hit && !this.has(hit.value)) this.setValue(hit.value);
	}

	onKeyDown(event) {
		const { key } = event;
		if (event.defaultPrevented || this.props.disabled) return;
		const vertical = key === 'ArrowDown' || key === 'ArrowUp';
		if (!this.popup.open) {
			if (vertical || (!this.typing && !this.#typed && (key === 'Enter' || key === ' '))) {
				event.preventDefault();
				this.open();
			} else this.#typeWhileClosed(event);
			return;
		}
		// Escape is for the panel. Tab moves on, from the owner.
		if (key === 'Escape') return;
		if (key === 'Tab') return this.popup.close();
		if (event.altKey && key === 'ArrowUp') {
			event.preventDefault();
			return this.popup.close();
		}
		if (key === 'Enter') {
			event.preventDefault();
			return this.choose(this.activeId);
		}
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		if (this.typing && (key === 'Home' || key === 'End')) return;
		this.#still = {};
		if (key === 'PageDown' || key === 'PageUp') {
			event.preventDefault();
			const enabled = this.roving.getEnabled();
			const at = enabled.findIndex((item) => item.id === this.activeId) + (key === 'PageDown' ? PAGE : -PAGE);
			this.#mark(enabled[Math.max(0, Math.min(enabled.length - 1, at))]);
		} else if (this.roving.handleKeyDown(event)) this.#shownAt = getScroll(this.viewport).y;
		else if (key === ' ' && !this.typing) {
			event.preventDefault();
			this.choose(this.activeId);
		}
	}
}
