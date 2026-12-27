// A list that a text field searches. The focus stays in the field; the item that Enter would
// choose is marked, and `value` says which.
import { onMoved, pointOf, scrollIntoView } from '#platform';
import { createContext } from '../context.js';
import { inPageOrder } from '../behaviors/page-order.js';
import { computeCommandScore } from './score.js';

export const commandContext = createContext('Command');
export const commandGroupContext = createContext('Command.Group');

// Results are sorted with `order`, a whole number: the better, the lower. What isn't in a
// group comes before the groups, and those that fit as well stay in the page's order.
const FINE = 1e8;
const BEST = 10;
const BEFORE_GROUPS = 1.1e9;
const toOrder = (score) => -Math.round(Math.min(BEST, score) * FINE);

/**
 * @typedef {object} Entry
 * @property {string} id
 * @property {object | null} node null while it isn't shown
 * @property {Group | null} group
 * @property {() => string} value
 * @property {() => string[]} keywords
 * @property {() => boolean} disabled
 * @property {() => boolean} forced shown whatever is searched for
 * @property {(event?: object) => void} choose
 *
 * @typedef {object} Group
 * @property {() => boolean} forced
 * @property {object | null} heading
 */

export class Command {
	/** Whether the items are known, so that none is really none. */
	ready = $state(false);
	listId = $state.raw(undefined);
	list = $state.raw(null);
	/** Gives the text to search for. */
	input = $state.raw(null);
	#entries = new Set();
	#changes = $state(0);
	#searched = null; // what was searched for when an item was last marked
	#had = false; // whether the marked item was there
	#pointer = null;
	#follow = null;

	/**
	 * @param {object} props the root's
	 * @param {(value: string) => void} setValue
	 */
	constructor(props, setValue) {
		this.props = props;
		this.setValue = setValue;
	}

	// ── what is shown, and where ─────────────────────────────────

	get search() {
		return this.input?.() ?? '';
	}
	get filtering() {
		return this.search !== '' && this.props.shouldFilter;
	}
	entries = $derived.by(() => {
		void this.#changes;
		return [...this.#entries];
	});
	#found = $derived.by(() => {
		const items = new Map();
		const groups = new Map();
		if (this.filtering) {
			const filter = this.props.filter ?? computeCommandScore;
			for (const entry of this.entries) {
				const value = entry.value();
				const score = value ? filter(value, this.search, entry.keywords()) : 0;
				items.set(entry, score);
				if (entry.group && score > 0) groups.set(entry.group, Math.max(score, groups.get(entry.group) ?? 0));
			}
		}
		return { items, groups };
	});
	count = $derived.by(() => {
		if (!this.filtering) return this.entries.length;
		let count = 0;
		for (const score of this.#found.items.values()) if (score > 0) count++;
		return count;
	});

	/** @param {Entry} entry */
	shows(entry) {
		// One without a value yet has to be drawn for its text to be known.
		if (!this.filtering || entry.forced() || entry.group?.forced() || !entry.value()) return true;
		return (this.#found.items.get(entry) ?? 0) > 0;
	}
	/** @param {Group} group */
	showsGroup(group) {
		return !this.filtering || group.forced() || this.#found.groups.has(group);
	}
	/** @param {Entry} entry */
	orderOf(entry) {
		if (!this.filtering) return undefined;
		return toOrder(this.#found.items.get(entry) ?? 0) - (entry.group ? 0 : BEFORE_GROUPS);
	}
	/** @param {Group} group */
	orderOfGroup(group) {
		return this.filtering ? toOrder(this.#found.groups.get(group) ?? 0) : undefined;
	}

	/** Those on the page, in the order they are seen. */
	shown() {
		const there = this.entries.filter((entry) => entry.node && entry.value() && this.shows(entry));
		if (!this.filtering) return inPageOrder(there, (entry) => entry.node);
		const block = (entry) => (entry.group ? this.orderOfGroup(entry.group) : this.orderOf(entry));
		return inPageOrder(
			there,
			(entry) => entry.node,
			(a, b) => block(a) - block(b) || (a.group === b.group ? this.orderOf(a) - this.orderOf(b) : 0),
		);
	}
	enabled() {
		return this.shown().filter((entry) => !entry.disabled());
	}

	add(entry) {
		this.#entries.add(entry);
		this.#changes++;
		return () => {
			this.#entries.delete(entry);
			this.#changes++;
		};
	}

	// ── the marked item ──────────────────────────────────────────

	marked = $derived.by(() => this.entries.find((entry) => entry.value() !== '' && entry.value() === this.props.value && this.shows(entry)));

	/** After a change: another search marks its first result, and so does losing the marked item. */
	keepMarked(items) {
		const { value } = this.props;
		const has = items.some((entry) => entry.value() === value);
		const first = this.#searched === null;
		const other = !first && this.#searched !== this.search;
		this.#searched = this.search;
		if (other || value === '' || (this.#had && !has)) this.mark(items[0]);
		else if (has && !this.#had && !(first && this.props.disableInitialScroll)) this.#show(this.marked);
		this.#had = items.length > 0 && (has || this.props.value !== value);
	}
	/** @param {Entry | undefined} entry */
	mark(entry, scroll = true) {
		const value = entry?.value() ?? '';
		if (value !== this.props.value) this.setValue(value);
		if (scroll) this.#show(entry);
	}
	/** Scrolls to an item, and again once a new list of results has its places. */
	#show(entry) {
		this.#follow?.();
		if (!entry?.node) return;
		const go = () => {
			if (!entry.node) return;
			// The first of a group brings the group's name along.
			const { group } = entry;
			if (group?.heading && this.shown().find((other) => other.group === group) === entry) scrollIntoView(group.heading);
			scrollIntoView(entry.node);
		};
		go();
		let done = false;
		let off = null;
		const stop = () => {
			done = true;
			off?.();
		};
		off = onMoved(entry.node, () => {
			if (done) return;
			stop();
			go();
		});
		this.#follow = stop;
	}
	stop() {
		this.#follow?.();
	}

	/** The pointer is over an item. A list that moves under a resting one marks nothing. */
	point(entry, event) {
		const at = pointOf(event);
		const last = this.#pointer;
		this.#pointer = at;
		if (last && last.x === at.x && last.y === at.y) return;
		if (!this.props.disablePointerSelection && !entry.disabled()) this.mark(entry, false);
	}
	choose(entry, event) {
		if (entry.disabled()) return;
		this.mark(entry, false);
		entry.choose(event);
	}

	// ── keys ─────────────────────────────────────────────────────

	#step(by) {
		const items = this.enabled();
		const at = items.indexOf(this.marked);
		if (at < 0) return this.mark(items[by > 0 ? 0 : items.length - 1]);
		const next = this.props.loop ? (at + by + items.length) % items.length : at + by;
		if (items[next]) this.mark(items[next]);
	}
	/** To the first item of the next group that has one. */
	#stepGroup(by) {
		const items = this.enabled();
		const at = items.indexOf(this.marked);
		const group = items[at]?.group;
		for (let i = at + by; items[i]; i += by) {
			if (!items[i].group || items[i].group === group) continue;
			return this.mark(items.find((entry) => entry.group === items[i].group));
		}
		this.#step(by);
	}
	#rows() {
		const rows = [];
		let group;
		for (const entry of this.shown()) {
			const row = rows[rows.length - 1];
			if (row && entry.group === group && row.length < this.props.columns) row.push(entry);
			else rows.push([entry]);
			group = entry.group;
		}
		return rows;
	}
	/** Up or down in a grid, in the same column where there is one. */
	#stepRow(by, skip) {
		const rows = this.#rows();
		const from = rows.findIndex((row) => row.includes(this.marked));
		if (from < 0) return this.#step(by);
		const column = rows[from].indexOf(this.marked);
		const usable = (entry) => entry && !entry.disabled();
		for (let i = 1 + skip; i <= rows.length; i++) {
			let at = from + by * i;
			if (this.props.loop) at = (at + rows.length * 2) % rows.length;
			// Two at a time still gets to the last row.
			else if (skip && i === 2 && !rows[at]) at -= by;
			const row = rows[at];
			if (!row || at === from) return;
			const entry = row[column] ?? row.filter(usable).pop();
			if (usable(entry)) return this.mark(entry);
		}
	}

	onKeyDown(event) {
		if (event.defaultPrevented) return;
		const { columns, vimBindings } = this.props;
		const { key } = event;
		const vim = vimBindings && event.ctrlKey ? { n: 'ArrowDown', j: 'ArrowDown', p: 'ArrowUp', k: 'ArrowUp', l: 'ArrowRight' }[key] : undefined;
		const to = vim ?? key;
		const sideways = to === 'ArrowLeft' || to === 'ArrowRight';
		const by = to === 'ArrowDown' || to === 'ArrowRight' ? 1 : -1;
		if (to === 'ArrowDown' || to === 'ArrowUp' || (sideways && columns)) {
			event.preventDefault();
			const rows = columns && !sideways;
			if (event.metaKey && rows) this.#stepGroup(by);
			else if (event.metaKey) this.#stepToEnd(by);
			else if (rows) this.#stepRow(by, event.altKey ? 1 : 0);
			else if (event.altKey) this.#stepGroup(by);
			else this.#step(by);
		} else if (key === 'Home' || key === 'End') {
			event.preventDefault();
			this.#stepToEnd(key === 'End' ? 1 : -1);
		} else if (key === 'Enter' && !event.isComposing) {
			event.preventDefault();
			if (this.marked) this.choose(this.marked, event);
		}
	}
	#stepToEnd(by) {
		const items = this.enabled();
		this.mark(items[by > 0 ? items.length - 1 : 0]);
	}
}
