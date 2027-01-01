// A panel that opens beside something, for menus, Select, Link preview and the like: what
// opened it, whether it is there, and closing it. `Content.svelte` places it.
import { untrack } from 'svelte';
import { createContext } from '../context.js';
import { Presence } from '../behaviors/presence.svelte.js';
import { POPOVER_EXIT_MS } from '../mount-motion.js';

export const popupContext = createContext('Popup');
export const groupContext = createContext('Group');

export class Popup {
	/** What it opened from, and where it goes unless `anchor` says otherwise. */
	trigger = $state.raw(null);
	/** A node or a rectangle, such as where a context menu was asked for. */
	anchor = $state.raw(null);
	content = $state.raw(null);
	/** Where it went: `{ x, y, side, align }`. */
	place = $state.raw({ x: 16, y: 16, side: 'bottom', align: 'center' });

	/**
	 * To be made while a component starts, as it has effects.
	 * @param {object} opts
	 * @param {string} opts.name as in `data-<name>-content`
	 * @param {() => boolean} opts.open
	 * @param {(open: boolean) => void} opts.setOpen
	 * @param {(open: boolean) => void} [opts.onComplete] after it has arrived or gone
	 * @param {number} [opts.exitMs] how long it takes to go
	 */
	constructor({ name, open, setOpen, onComplete, exitMs = POPOVER_EXIT_MS }) {
		this.name = name;
		this.id = `bits-${name}-${++count}`;
		this.isOpen = open;
		this.setOpen = setOpen;
		this.presence = new Presence(false, exitMs, (now) => onComplete?.(now));
		let first = true;
		$effect(() => {
			const now = open();
			// One that starts closed hasn't gone.
			if (first && !now) return void (first = false);
			first = false;
			untrack(() => this.presence.setPresent(now));
		});
		$effect(() => () => this.presence.destroy());
	}

	get open() {
		return this.isOpen();
	}
	get state() {
		return this.open ? 'open' : 'closed';
	}
	toggle() {
		this.setOpen(!this.open);
	}
	close() {
		this.setOpen(false);
	}
}

let count = 0;

/** What a callback gets that may stop what comes next, with `preventDefault()`. */
export function askFirst(callback, more) {
	const event = {
		...more,
		defaultPrevented: false,
		preventDefault() {
			this.defaultPrevented = true;
		}
	};
	callback?.(event);
	return !event.defaultPrevented;
}
