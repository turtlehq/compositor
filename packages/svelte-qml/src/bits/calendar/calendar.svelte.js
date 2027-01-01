// What Calendar and Range calendar have in common, and what a press on a day does in each:
// a CalendarState is given one of Days or Range. They aren't subclasses, as a $derived in one
// has no `this` in Qt.
import { flushSync } from 'svelte';
import { dateFormat, focus } from '#platform';
import { createContext, flag } from '../context.js';
import {
	createMonths, daysIn, isAfter, isBefore, isBetween, isSameDay, isSameMonth, todaysDate, withTimeOf, yearsAround
} from './dates.js';

export const calendarContext = createContext('Calendar');
export const cellContext = createContext('Calendar.Cell');

const STEPS = { ArrowDown: 7, ArrowUp: -7, ArrowLeft: -1, ArrowRight: 1 };
const keyOf = (date, month) => `${month.year}-${month.month}|${date.year}-${date.month}-${date.day}`;

export class CalendarState {
	/** The date whose month is the first one shown. */
	#first = $state.raw(null);
	#nodes = new Map();

	/** @param props what Root was given; read anew each time, and `placeholder` and `value` can be set */
	constructor(props, name, Choice) {
		this.props = props;
		this.name = name;
		this.choice = new Choice(props, this);
		this.#first = props.placeholder;
		// The app can move the placeholder, and a new value moves it too.
		$effect.pre(() => {
			const { placeholder } = props;
			if (!this.months.some((month) => isSameMonth(month.value, placeholder))) this.#first = placeholder;
		});
		let seen;
		$effect.pre(() => {
			const chosen = this.choice.latest;
			if (chosen && chosen !== seen) this.moveTo(chosen);
			seen = chosen;
		});
	}

	format = $derived.by(() => dateFormat(this.props.locale));
	months = $derived.by(() => createMonths({
		date: this.#first,
		count: this.props.numberOfMonths,
		firstDay: this.props.weekStartsOn ?? this.format.firstDay,
		fixedWeeks: this.props.fixedWeeks
	}));
	weekdays = $derived.by(() => {
		const first = this.props.weekStartsOn ?? this.format.firstDay;
		return Array.from({ length: 7 }, (_, i) => this.format.weekday((first + i) % 7, this.props.weekdayFormat));
	});
	today = $derived.by(() => (this.months, todaysDate()));
	years = $derived.by(() => yearsAround(this.props.placeholder.year, this.props.minValue, this.props.maxValue));

	/** Every day that can be reached, in the order they are shown. */
	cells = $derived.by(() => this.months.reduce((all, month) => all.concat(this.#reachable(month)), []));

	#reachable(month) {
		return month.dates
			.filter((date) => this.#isShown(date) && !this.isDisabled(date) && !(this.props.disableDaysOutsideMonth && !isSameMonth(date, month.value)))
			.map((date) => ({ date, month: month.value }));
	}

	#isShown = (date) => this.months.some((month) => isSameMonth(date, month.value));
	isOutside = (date) => !this.#isShown(date);

	/** Where Tab stops: the placeholder, or the first day that can be used where it can't. */
	tabStop = $derived.by(() => {
		const { placeholder } = this.props;
		if (!this.isDisabled(placeholder)) return placeholder;
		return this.cells.find((cell) => isSameMonth(cell.date, cell.month))?.date ?? placeholder;
	});

	heading = $derived.by(() => {
		const { format } = this;
		const { monthFormat, yearFormat } = this.props;
		const first = this.months[0].value, last = this.months[this.months.length - 1].value;
		const monthOf = (date) => (typeof monthFormat === 'function' ? monthFormat(date.month) : format.month(date.month, 'long'));
		const yearOf = (date) => (typeof yearFormat === 'function' ? yearFormat(date.year) : format.number(date.year));
		if (this.months.length > 1) {
			return first.year === last.year
				? `${monthOf(first)} - ${monthOf(last)} ${yearOf(last)}`
				: `${monthOf(first)} ${yearOf(first)} - ${monthOf(last)} ${yearOf(last)}`;
		}
		if (typeof monthFormat !== 'function' && typeof yearFormat !== 'function') return format.monthAndYear(first, { month: monthFormat, year: yearFormat });
		return `${typeof monthFormat === 'function' ? monthFormat(first.month) : format.month(first.month, monthFormat)} ${yearOf(first)}`;
	});
	label = $derived.by(() => `${this.props.calendarLabel} ${this.heading}`);

	canGoNext = $derived.by(() => {
		const { maxValue, disabled } = this.props;
		if (!maxValue) return true;
		return !disabled && !isAfter(this.months[this.months.length - 1].value.add({ months: 1 }).set({ day: 1 }), maxValue);
	});
	canGoBack = $derived.by(() => {
		const { minValue, disabled } = this.props;
		if (!minValue) return true;
		return !disabled && !isBefore(this.months[0].value.subtract({ months: 1 }).set({ day: 35 }), minValue);
	});

	isDisabled = (date) => {
		const { disabled, isDateDisabled, minValue, maxValue } = this.props;
		return Boolean(disabled || isDateDisabled(date) || (minValue && isBefore(date, minValue)) || (maxValue && isAfter(date, maxValue)));
	};
	isUnavailable = (date) => Boolean(this.props.isDateUnavailable(date));

	// ── moving ───────────────────────────────────────────────────

	moveTo(date) {
		if (this.props.placeholder !== date) this.props.placeholder = date;
	}

	/** One month, or as many as are shown. */
	page(by) {
		if (by > 0 ? !this.canGoNext : !this.canGoBack) return;
		const date = this.months[0].value.add({ months: this.props.pagedNavigation ? by * this.months.length : by });
		this.#first = date;
		this.moveTo(date);
	}

	register(date, month, node) {
		const key = keyOf(date, month);
		this.#nodes.set(key, node);
		return () => {
			if (this.#nodes.get(key) === node) this.#nodes.delete(key);
		};
	}

	/** The day that Tab stops at, for a picker that has just opened. */
	focusDay() {
		const cell = this.cells.find(({ date, month }) => isSameDay(date, this.tabStop) && isSameMonth(date, month));
		const node = cell && this.#nodes.get(keyOf(cell.date, cell.month));
		if (node) focus(node);
		return Boolean(node);
	}

	#goTo(cell) {
		if (!cell) return;
		this.moveTo(cell.date);
		const node = this.#nodes.get(keyOf(cell.date, cell.month));
		if (node) focus(node);
	}

	/** The months before or after the ones shown. */
	#turn(by) {
		if (by > 0 ? !this.canGoNext : !this.canGoBack) return false;
		const date = this.months[0].value.add({ months: by > 0 ? this.months.length : -this.months.length });
		this.#first = date;
		this.moveTo(date);
		// The days have to be there to take the focus.
		flushSync();
		return true;
	}

	/** To a day, or the same weekday beyond it where it can't be used. What is no longer shown is given back. */
	#goByWeeks(date, by) {
		for (; this.#isShown(date); date = date.add({ days: by })) {
			const cell = this.cells.find((one) => isSameDay(one.date, date) && isSameMonth(one.date, one.month));
			if (cell) return void this.#goTo(cell);
		}
		return date;
	}

	#step(date, month, by) {
		if (Math.abs(by) === 7) {
			const beyond = this.#goByWeeks(date.add({ days: by }), by);
			if (beyond && this.#turn(by)) this.#goByWeeks(beyond, by);
			return;
		}
		const { cells } = this;
		const next = cells.findIndex((cell) => isSameDay(cell.date, date) && isSameMonth(cell.month, month)) + by;
		if (next >= 0 && next < cells.length) this.#goTo(cells[next]);
		else if (this.#turn(by)) this.#goTo(this.cells[next < 0 ? this.cells.length - 1 : 0]);
	}

	onkeydown(event, date, month) {
		if (STEPS[event.key]) {
			event.preventDefault();
			this.#step(date, month, STEPS[event.key]);
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			this.press(date);
		}
	}

	press(date) {
		if (this.props.readonly || this.isDisabled(date) || this.isUnavailable(date)) return;
		this.choice.choose(date);
	}

	part = (name) => `data-${this.name}-${name}`;
	/** What Root, Grid, Header and the like all say. */
	shared = $derived.by(() => ({ 'data-disabled': flag(this.props.disabled), 'data-readonly': flag(this.props.readonly) }));
}

/** One day, or several. */
export class Days {
	constructor(props, root) {
		this.props = props;
		this.root = root;
	}

	get #all() {
		const { value } = this.props;
		return Array.isArray(value) ? value : value ? [value] : [];
	}
	get latest() {
		const all = this.#all;
		return all[all.length - 1];
	}

	isInvalid = $derived.by(() => this.#all.some((date) => this.root.isDisabled(date) || this.root.isUnavailable(date)));
	isSelected = (date) => this.#all.some((one) => isSameDay(one, date));
	hover() {}
	about() {
		return {};
	}

	choose(date) {
		const { value, type, preventDeselect, maxDays } = this.props;
		const was = this.isSelected(date);
		if (type === 'multiple') {
			const all = Array.isArray(value) ? value : [];
			if (was && preventDeselect) return;
			// Past the most that can be chosen, it starts over.
			let next = was ? all.filter((one) => !isSameDay(one, date)) : maxDays && all.length >= maxDays ? [date] : [...all, date];
			if (!next.length) next = undefined;
			this.props.value = next;
			this.root.moveTo(date);
			return;
		}
		if (was && !preventDeselect) {
			this.props.value = undefined;
			this.root.moveTo(date);
			return;
		}
		this.props.value = withTimeOf(date, value);
		this.props.onDateSelect?.();
	}
}

/** From one day to another. */
export class Range {
	/** The day that the pointer or the focus is on, for showing what would be chosen. */
	#over = $state.raw(null);

	constructor(props, root) {
		this.props = props;
		this.root = root;
		// What the app set may be the wrong way round, or not allowed.
		$effect.pre(() => {
			const { start, end } = this;
			if (!start || !end) return;
			if (!this.#isAllowed(start, end)) this.#set(props.excludeDisabled && this.#hasDisabled(start, end) ? undefined : end, undefined);
			else if (isBefore(end, start)) this.#set(end, start);
		});
	}

	get start() {
		return this.props.value?.start;
	}
	get end() {
		return this.props.value?.end;
	}
	get latest() {
		return this.start;
	}

	isInvalid = $derived.by(() => {
		const { start, end } = this;
		if ([start, end].some((date) => date && (this.root.isDisabled(date) || this.root.isUnavailable(date)))) return true;
		return Boolean(start && end && isBefore(end, start));
	});

	#ordered = (a, b) => (isBefore(b, a) ? [b, a] : [a, b]);
	#hasDisabled(a, b) {
		const [start, end] = this.#ordered(a, b);
		for (let date = start; !isAfter(date, end); date = date.add({ days: 1 })) if (this.root.isDisabled(date)) return true;
		return false;
	}
	#isAllowed(a, b) {
		const { minDays, maxDays, excludeDisabled } = this.props;
		const days = daysIn(...this.#ordered(a, b));
		if ((minDays && days < minDays) || (maxDays && days > maxDays)) return false;
		return !(excludeDisabled && this.#hasDisabled(a, b));
	}

	isSelected = (date) => {
		const { start, end } = this;
		if (start && isSameDay(start, date)) return true;
		if (end && isSameDay(end, date)) return true;
		return Boolean(start && end && isBetween(date, start, end));
	};

	/** What a press on the day under the pointer would choose. */
	highlighted = $derived.by(() => {
		const { start, end } = this;
		if (!start || end || !this.#over) return null;
		const [from, to] = this.#ordered(start, this.#over);
		for (let date = from.add({ days: 1 }); isBefore(date, to); date = date.add({ days: 1 })) {
			if (this.root.isDisabled(date) || this.root.isUnavailable(date)) return null;
		}
		return { start: from, end: to };
	});
	hover(date) {
		this.#over = date;
	}

	about(date) {
		const { start, end } = this;
		const isStart = Boolean(start && isSameDay(start, date)), isEnd = Boolean(end && isSameDay(end, date));
		return {
			'data-selection-start': flag(isStart),
			'data-selection-end': flag(isEnd),
			'data-range-start': flag(isStart),
			'data-range-end': flag(end ? isEnd : isStart),
			'data-range-middle': flag(!isStart && !isEnd && this.isSelected(date)),
			'data-highlighted': flag(this.highlighted && isBetween(date, this.highlighted.start, this.highlighted.end))
		};
	}

	#set(start, end) {
		const before = { start: this.start, end: this.end };
		this.props.value = { start, end };
		if (before.start !== start) this.props.onStartValueChange?.(start);
		if (before.end !== end) this.props.onEndValueChange?.(end);
		if (start && end) this.props.onRangeSelect?.();
	}

	choose(date) {
		const { start, end } = this;
		if (start && end && isSameDay(end, date) && !this.props.preventDeselect) {
			this.#set(undefined, undefined);
			this.root.moveTo(date);
		} else if (!start || end || !this.#isAllowed(start, date)) {
			this.#set(date, undefined);
		} else {
			this.#set(...this.#ordered(start, date));
		}
	}
}

/** One day in one month's grid. */
export class CellState {
	constructor(root, props) {
		this.root = root;
		this.props = props;
	}

	get date() {
		return this.props.date;
	}
	outsideMonth = $derived.by(() => !isSameMonth(this.props.date, this.props.month));
	disabled = $derived.by(() => this.root.isDisabled(this.props.date) || (this.outsideMonth && this.root.props.disableDaysOutsideMonth));
	unavailable = $derived.by(() => this.root.isUnavailable(this.props.date));
	selected = $derived.by(() => this.root.choice.isSelected(this.props.date));
	told = $derived.by(() => ({ disabled: this.disabled, unavailable: this.unavailable, selected: this.selected, day: this.root.format.number(this.props.date.day) }));
	attributes = $derived.by(() => {
		const { root } = this;
		const { date } = this.props;
		return {
			'aria-disabled': this.disabled || this.unavailable,
			'data-unavailable': flag(this.unavailable),
			'data-today': flag(isSameDay(date, root.today)),
			'data-outside-month': flag(this.outsideMonth),
			'data-outside-visible-months': flag(root.isOutside(date)),
			'data-focused': flag(isSameDay(date, root.props.placeholder)),
			...root.choice.about(date),
			'data-selected': flag(this.selected),
			'data-value': date.toString(),
			'data-disabled': flag(this.disabled)
		};
	});
}
