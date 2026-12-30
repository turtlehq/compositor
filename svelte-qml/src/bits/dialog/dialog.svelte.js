// What Dialog and Alert dialog share. Opening, closing and leaving are a Popup's; a dialog
// takes the focus, and knows its title and the dialogs opened from it.
import { untrack } from 'svelte';
import { createContext } from '../context.js';
import { DIALOG_EXIT_MS } from '../mount-motion.js';
import { Popup } from '../popup/popup.svelte.js';

export const dialogContext = createContext('Dialog');

export class DialogRoot extends Popup {
	titleId = $state.raw(null);
	descriptionId = $state.raw(null);
	/** How many dialogs opened from this one are open, and from those. */
	nestedOpen = $state(0);

	constructor(opts) {
		super({ exitMs: DIALOG_EXIT_MS, ...opts });
		this.parent = opts.parent;
		this.depth = this.parent ? this.parent.depth + 1 : 0;
		this.#tellParent();
	}

	// Not in the constructor: in a class that extends another, Qt's engine has no `this`
	// in the constructor's arrow functions.
	#tellParent() {
		$effect(() => {
			if (!this.parent || !this.open) return;
			untrack(() => this.parent.countNested(1));
			return () => untrack(() => this.parent.countNested(-1));
		});
	}

	countNested(by) {
		this.nestedOpen += by;
		this.parent?.countNested(by);
	}
}
