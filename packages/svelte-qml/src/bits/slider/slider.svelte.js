import { focus, getRect, pointOf } from '#platform';
import { createContext } from '../context.js';
import { Steps } from './steps.js';

export const sliderContext = createContext('Slider');

const NONE = { width: 0, height: 0 };

export class Slider {
	node = null;
	size = $state.raw(NONE);
	thumbSize = $state.raw(NONE);
	/** The thumb that is being dragged. */
	active = $state(-1);
	#thumbs = new Map(); // by index: { node, disabled() }

	/**
	 * @param {object} props the root's
	 * @param {(value: number | number[]) => void} setValue
	 */
	constructor(props, setValue) {
		this.props = props;
		this.setValue = setValue;
	}

	steps = $derived.by(() => new Steps(this.props.step, this.props.min, this.props.max));

	get vertical() {
		return this.props.orientation === 'vertical';
	}
	get multiple() {
		return this.props.type === 'multiple';
	}
	get values() {
		const { value } = this.props;
		return this.multiple ? value : [value];
	}
	/** At least one, so that a list without values can get its first by dragging. */
	get thumbCount() {
		return Math.max(1, this.values.length);
	}

	// ── places ───────────────────────────────────────────────────

	get length() {
		return this.vertical ? this.size.height : this.size.width;
	}
	/** How far a value is from the start, in pixels. The ends leave room for half a thumb. */
	along(value) {
		const { min, max, trackPadding, thumbPositioning } = this.props;
		const { length } = this;
		let room = 0;
		if (trackPadding > 0) room = (length * trackPadding) / 100;
		else if (thumbPositioning !== 'exact') room = (this.vertical ? this.thumbSize.height : this.thumbSize.width) / 2;
		const part = max > min ? (value - min) / (max - min) : 0;
		return room + part * Math.max(0, length - room * 2);
	}
	/**
	 * Where something of `size` goes to be at a value. `before` is how much of it is on the
	 * near side: half, unless it is a tick at an end. `beside` puts it next to the slider.
	 */
	place(value, size, { before = 0.5, beside = null } = {}) {
		const at = this.along(value);
		if (this.vertical) {
			const x = beside === 'left' ? -size.width : beside === 'right' ? this.size.width : (this.size.width - size.width) / 2;
			return { x: Math.round(x), y: Math.round(this.length - at - size.height * (1 - before)) };
		}
		const y = beside === 'top' ? -size.height : beside === 'bottom' ? this.size.height : (this.size.height - size.height) / 2;
		return { x: Math.round(at - size.width * before), y: Math.round(y) };
	}
	range = $derived.by(() => {
		const { values } = this;
		const from = values.length > 1 ? this.along(Math.min(...values)) : 0;
		let to = values.length ? this.along(Math.max(...values)) : from;
		// With padding, the end of the track is reached only by the highest value.
		if (!this.multiple && this.props.trackPadding > 0 && values[0] >= this.props.max) to = this.length;
		if (this.vertical) return { y: Math.round(this.length - to), height: Math.round(to - from) };
		return { x: Math.round(from), width: Math.round(to - from) };
	});
	isBounded(value) {
		const { values } = this;
		return values.length > 1 ? value >= Math.min(...values) && value <= Math.max(...values) : value <= values[0];
	}

	// ── values ───────────────────────────────────────────────────

	addThumb(index, node, disabled) {
		const thumb = { node, disabled };
		this.#thumbs.set(index, thumb);
		return () => {
			if (this.#thumbs.get(index) === thumb) this.#thumbs.delete(index);
		};
	}
	/** Every value on a step, as the slider can't show another. */
	tidy() {
		const { values, steps } = this;
		const tidy = values.map((value) => steps.snap(value));
		if (tidy.some((value, i) => value !== values[i])) this.setValue(this.multiple ? tidy : tidy[0]);
	}
	set(index, to) {
		const next = this.steps.snap(to);
		const { values } = this;
		if (values[index] === next) return;
		if (!this.multiple) return this.setValue(next);
		const all = values.slice();
		all[index] = next;
		// One that is moved past its neighbour becomes that one.
		const other = next > values[index] ? index + 1 : index - 1;
		if (this.props.autoSort && other >= 0 && other < values.length && (next - values[other]) * (other - index) > 0) {
			all[index] = values[other];
			all[other] = next;
			if (this.active === index) this.active = other;
			focus(this.#thumbs.get(other)?.node, { preventScroll: true });
		}
		this.setValue(all);
	}
	commit() {
		this.props.onValueCommit?.(this.props.value);
	}

	// ── the pointer ──────────────────────────────────────────────

	press(event) {
		if (this.props.disabled || event.button > 0) return false;
		const at = pointOf(event);
		let nearest = -1;
		let least = Infinity;
		for (const [index, { node, disabled }] of [...this.#thumbs].sort((a, b) => a[0] - b[0])) {
			if (disabled()) continue;
			const rect = getRect(node);
			const far = this.vertical ? Math.abs(at.y - rect.y - rect.height / 2) : Math.abs(at.x - rect.x - rect.width / 2);
			if (far < least) [nearest, least] = [index, far];
		}
		if (nearest < 0) return false;
		// Or the browser would take the focus away again.
		event.preventDefault();
		this.active = nearest;
		focus(this.#thumbs.get(nearest).node, { preventScroll: true });
		this.drag(event);
		return true;
	}
	drag(event) {
		if (this.active < 0 || this.props.disabled) return;
		const at = pointOf(event);
		const track = getRect(this.node);
		const length = this.vertical ? track.height : track.width;
		if (length <= 0) return;
		const part = this.vertical ? (track.y + length - at.y) / length : (at.x - track.x) / length;
		const { min, max } = this.props;
		this.set(this.active, min + Math.max(0, Math.min(1, part)) * (max - min));
	}
	release() {
		if (this.active < 0) return;
		this.active = -1;
		this.commit();
	}

	// ── keys, on a thumb ─────────────────────────────────────────

	onKeyDown(event, index) {
		const { min, max } = this.props;
		const { key } = event;
		if (key === 'Home') this.set(index, min);
		else if (key === 'End') this.set(index, max);
		else {
			const up = key === 'ArrowUp' || key === 'ArrowRight';
			if (!up && key !== 'ArrowDown' && key !== 'ArrowLeft') return;
			if (this.vertical && (key === 'ArrowLeft' || key === 'ArrowRight')) return;
			if (event.metaKey) this.set(index, up ? max : min);
			else this.set(index, this.steps.next(this.values[index], up ? 1 : -1));
		}
		event.preventDefault();
		this.commit();
	}
}
