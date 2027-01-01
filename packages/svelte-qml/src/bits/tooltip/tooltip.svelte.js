import { getRect, pointOf } from '#platform';
import { createContext } from '../context.js';

export const tooltipContext = createContext('Tooltip');
export const providerContext = createContext('Tooltip.Provider');

export const DEFAULTS = {
	delayDuration: 700,
	disableHoverableContent: false,
	disableCloseOnTriggerClick: false,
	disabled: false,
	ignoreNonKeyboardFocus: false,
	/** How long after one closes the next still opens at once. */
	skipDelayDuration: 300
};

/** How long the pointer may take from a trigger to its panel. */
const CROSSING_MS = 180;

/** What the tooltips in one part of a page share: one is open at a time. */
export class TooltipProvider {
	#open = null;
	#timer = null;
	/** Whether the next one waits before it opens. */
	waits = true;

	constructor(props) {
		this.props = props;
	}
	opened(tooltip) {
		clearTimeout(this.#timer);
		if (this.#open && this.#open !== tooltip) this.#open.close();
		this.waits = false;
		this.#open = tooltip;
	}
	closed(tooltip) {
		if (this.#open !== tooltip) return;
		this.#open = null;
		clearTimeout(this.#timer);
		const { skipDelayDuration } = this.props;
		if (skipDelayDuration > 0) this.#timer = setTimeout(() => (this.waits = true), skipDelayDuration);
		else this.waits = true;
	}
}

/** For tooltips without a Provider around them. */
export const everywhere = new TooltipProvider(DEFAULTS);

/** Lets triggers outside a Root open its tooltip. */
export class TooltipTether {
	triggers = new Map();
	root = $state.raw(null);

	open(id) {
		if (this.triggers.has(id)) this.root?.showFor(id);
	}
	close() {
		this.root?.close();
	}
	get isOpen() {
		return this.root?.popup.open ?? false;
	}
}
export const createTether = () => new TooltipTether();

export class Tooltip {
	activeId = $state.raw(null);
	/** It opened after a wait, and not at once. */
	delayed = $state(false);
	byFocus = false;
	#timer = null;

	/**
	 * @param {import('../popup/popup.svelte.js').Popup} popup
	 * @param {TooltipProvider} provider
	 * @param {object} props the root's; what isn't set there is the provider's
	 * @param {Map<string, { node: object, payload: () => unknown }>} triggers
	 */
	constructor(popup, provider, props, triggers) {
		this.popup = popup;
		this.provider = provider;
		this.props = props;
		this.triggers = triggers;
	}

	option(name) {
		return this.props[name] ?? this.provider.props[name];
	}
	get state() {
		return !this.popup.open ? 'closed' : this.delayed ? 'delayed-open' : 'instant-open';
	}
	get payload() {
		return this.triggers.get(this.activeId)?.payload() ?? null;
	}

	/** Which trigger it is about: the panel goes beside that one. */
	activate(id) {
		const trigger = this.triggers.get(id);
		if (!trigger) return;
		this.activeId = id;
		this.popup.trigger = trigger.node;
	}
	/** It was opened by the app, which may not have said for which trigger. */
	activateAny() {
		if (!this.triggers.has(this.activeId)) this.activate(this.triggers.keys().next().value);
	}
	remove(id) {
		this.triggers.delete(id);
		if (this.activeId === id) this.close();
	}

	enter(id) {
		clearTimeout(this.#timer);
		if (this.popup.open && this.activeId === id) return;
		this.byFocus = false;
		this.activate(id);
		const delay = this.option('delayDuration');
		if (this.popup.open || !this.provider.waits || !(delay > 0)) this.#show(false);
		else this.#timer = setTimeout(() => this.#show(true), delay);
	}
	/** The pointer left a trigger. It may be on its way to the panel, on the side that is. */
	leave(id, event) {
		clearTimeout(this.#timer);
		if (!this.popup.open || this.activeId !== id || this.byFocus) return;
		if (this.option('disableHoverableContent') || !this.#facesPanel(pointOf(event))) this.close();
		else this.cross();
	}
	#facesPanel(at) {
		const { trigger, place } = this.popup;
		const rect = getRect(trigger);
		if (place.side === 'top') return at.y <= rect.y + 1;
		if (place.side === 'bottom') return at.y >= rect.y + rect.height - 1;
		if (place.side === 'left') return at.x <= rect.x + 1;
		return at.x >= rect.x + rect.width - 1;
	}
	cross() {
		clearTimeout(this.#timer);
		if (!this.byFocus) this.#timer = setTimeout(() => this.close(), CROSSING_MS);
	}
	stay() {
		clearTimeout(this.#timer);
	}

	showFor(id, byFocus = false) {
		clearTimeout(this.#timer);
		this.activate(id);
		this.byFocus = byFocus;
		this.#show(false);
	}
	#show(delayed) {
		if (this.option('disabled')) return;
		this.delayed = delayed;
		this.popup.setOpen(true);
	}
	close() {
		clearTimeout(this.#timer);
		this.popup.close();
	}
}
