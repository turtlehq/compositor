import { createContext } from '../context.js';

export const popoverContext = createContext('Popover');

/** Opening by the pointer resting on the trigger, on top of what a Popup does. */
export class PopoverRoot {
	/** Opened that way, and not yet used: it leaves the focus alone, and closes behind the pointer. */
	byHover = $state(false);
	closeDelay = 300;
	#timer = null;

	/** @param {import('../popup/popup.svelte.js').Popup} popup */
	constructor(popup) {
		this.popup = popup;
	}

	enter(delay) {
		this.stay();
		if (this.popup.open) return;
		this.#timer = setTimeout(() => {
			this.byHover = true;
			this.popup.setOpen(true);
		}, delay);
	}
	/** The pointer may be on its way from the trigger to the panel, or back. */
	leave() {
		this.stay();
		if (this.popup.open && this.byHover) this.#timer = setTimeout(() => this.popup.close(), this.closeDelay);
	}
	stay() {
		clearTimeout(this.#timer);
	}
	/** Someone used it, so it stays until it is closed. */
	keep() {
		this.stay();
		this.byHover = false;
	}
	toggle() {
		const keep = this.popup.open && this.byHover;
		this.keep();
		if (!keep) this.popup.toggle();
	}
}
