import { getPadding, getRect, getScroll, onMoved, onScroll, pointOf, setScroll, setScrollX } from '#platform';
import { createContext } from '../context.js';
import { placeThumb, scrollFor } from './thumb.js';

export const scrollAreaContext = createContext('ScrollArea');
export const scrollbarContext = createContext('ScrollArea.Scrollbar');

/** After this long without moving, it isn't being scrolled any more. */
const SETTLED = 100;
const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 };

/** One of the two scrollbars. */
export class Bar {
	/** How big it is, and the space it keeps around its thumb. */
	size = $state.raw({ width: 0, height: 0 });
	padding = $state.raw(NO_PADDING);
	scrolling = $state(false);
	over = $state(false);
	/** Where in the thumb it is held, while it is. */
	grab = $state.raw(null);
	node = null;
	#timer;

	constructor(area, vertical) {
		this.area = area;
		this.vertical = vertical;
	}

	get metrics() {
		const { x, y, viewW, viewH, contentW, contentH } = this.area.metrics;
		const { size, padding } = this;
		return this.vertical
			? { view: viewH, content: contentH, at: y, length: size.height, start: padding.top, end: padding.bottom }
			: { view: viewW, content: contentW, at: x, length: size.width, start: padding.left, end: padding.right };
	}
	get overflowing() {
		const { view, content } = this.metrics;
		// Half a pixel is rounding, not something to scroll to.
		return content - view > 0.5;
	}
	get visible() {
		const { type } = this.area.props;
		if (type === 'always') return true;
		if (!this.overflowing) return false;
		if (type === 'auto' || this.grab !== null) return true;
		return type === 'scroll' ? this.scrolling || this.over : this.area.hovering;
	}
	get thumb() {
		const { size, offset } = placeThumb(this.metrics);
		const { padding } = this;
		return this.vertical
			? { x: padding.left, y: offset, width: Math.max(0, this.size.width - padding.left - padding.right), height: size }
			: { x: offset, y: padding.top, width: size, height: Math.max(0, this.size.height - padding.top - padding.bottom) };
	}

	measure(size) {
		this.size = size;
		this.padding = getPadding(this.node);
	}
	scrollTo(to) {
		(this.vertical ? setScroll : setScrollX)(this.area.viewport, to);
		this.area.read();
	}

	scrolled() {
		this.scrolling = true;
		this.#rest(SETTLED + this.area.props.scrollHideDelay);
	}
	hover(over) {
		this.over = over;
		if (!over && this.area.props.type === 'scroll') {
			this.scrolling = true;
			this.#rest(this.area.props.scrollHideDelay);
		}
	}
	#rest(after) {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => (this.scrolling = false), after);
	}

	/** On the thumb, takes hold of it. Beside it, brings its middle there first. */
	press(event) {
		if (!this.overflowing) return false;
		const at = this.#along(event);
		const { size, offset } = placeThumb(this.metrics);
		const on = at >= offset && at < offset + size;
		this.grab = on ? at - offset : size / 2;
		if (!on) this.drag(event);
		return true;
	}
	drag(event) {
		if (this.grab !== null) this.scrollTo(scrollFor(this.#along(event) - this.grab, this.metrics));
	}
	release() {
		this.grab = null;
	}
	#along(event) {
		const at = pointOf(event);
		const box = getRect(this.node);
		return this.vertical ? at.y - box.y : at.x - box.x;
	}

	destroy() {
		clearTimeout(this.#timer);
	}
}

export class ScrollArea {
	viewport = null;
	metrics = $state.raw({ x: 0, y: 0, maxX: 0, max: 0, viewW: 0, viewH: 0, contentW: 0, contentH: 0 });
	hovering = $state(false);
	/** The bars that are there, whether they show or not. */
	x = $state.raw(null);
	y = $state.raw(null);
	hasCorner = $state(false);
	#timer;

	constructor(props) {
		this.props = props;
	}

	/** The square between two bars, which end where it starts. */
	get corner() {
		const { x, y } = this;
		if (!x?.visible || !y?.visible || this.props.type === 'scroll') return null;
		return { width: y.size.width, height: x.size.height };
	}

	read() {
		if (!this.viewport) return;
		const now = getScroll(this.viewport);
		const last = this.metrics;
		if (Object.keys(now).every((key) => now[key] === last[key])) return;
		this.metrics = now;
		// Not when only the content or the view changed size.
		if (now.y !== last.y) this.y?.scrolled();
		if (now.x !== last.x) this.x?.scrolled();
	}

	bindViewport(node) {
		this.viewport = node;
		const off = onScroll(node, () => this.read());
		queueMicrotask(() => this.read());
		return () => {
			off();
			if (this.viewport === node) this.viewport = null;
		};
	}
	bindContent(node) {
		return onMoved(node, () => this.read());
	}

	hover(over) {
		clearTimeout(this.#timer);
		if (over) this.hovering = true;
		else this.#timer = setTimeout(() => (this.hovering = false), this.props.scrollHideDelay);
	}

	destroy() {
		clearTimeout(this.#timer);
	}
}
