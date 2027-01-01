// What Date field and Time field are made of, on their own or as the two ends of a range.
import { dateFormat, focus } from '#platform';
import { inPageOrder } from '../behaviors/page-order.js';
import { hasTime, isBefore, Time, ZonedDateTime } from '../calendar/dates.js';
import { createContext, flag } from '../context.js';
import { emptyText } from './empty.js';
import {
	DATE_PARTS, emptyPart, eraseDigit, limits, numberOf, realHour, shownHour, step, TIME_PARTS, typeDigit, written
} from './typing.js';

/** A field: the segments and the input ask it. */
export const fieldContext = createContext('DateField');
/** What the label and the message about a mistake belong to: a field, or a range of two. */
export const fieldsContext = createContext('DateField.Root');

export const FINER = { hour: ['hour'], minute: ['hour', 'minute'], second: ['hour', 'minute', 'second'] };

/** The segments of a field, or of both in a range, in the order they are in on the page. */
export class Segments {
	#all = [];

	add(node) {
		this.#all.push(node);
		return () => (this.#all = this.#all.filter((one) => one !== node));
	}
	#go(from, by) {
		const all = inPageOrder(this.#all, (node) => node);
		const next = all[from ? all.indexOf(from) + by : 0];
		if (next) focus(next);
	}
	first = () => this.#go(null, 0);
	next = (node) => this.#go(node, 1);
	back = (node) => this.#go(node, -1);
}

/** "GMT+1": the short names that some languages have need Intl. */
function zoneText({ offset }) {
	const minutes = Math.abs(offset) / 60_000;
	if (!minutes) return 'GMT';
	const rest = minutes % 60;
	return `GMT${offset < 0 ? '-' : '+'}${Math.floor(minutes / 60)}${rest ? `:${written('minute', rest)}` : ''}`;
}

export const timeOf = (value) => new Time(value.hour, value.minute, value.second, value.millisecond);

/** What a field, or a range of two, has in common for its parts. */
export class Fields {
	labelId = $state();

	/**
	 * @param {string} name as in `data-<name>-label`
	 * @param {Record<string, FieldState>} all by the `type` of their input
	 */
	constructor(name, props, all, segments) {
		this.name = name;
		this.props = props;
		this.all = all;
		this.segments = segments;
	}
	get isInvalid() {
		return Object.keys(this.all).some((type) => this.all[type].isInvalid);
	}
}

/** Why a value can't be: `{ reason, message }`, or false. */
export function mistake({ validate, minValue, maxValue }, values, given, isTime) {
	if (values.some((value) => !value)) return false;
	const message = validate?.(given);
	if (message) return { reason: 'custom', message };
	const plain = (value) => (isTime ? timeOf(value) : value);
	if (minValue && values.some((value) => isBefore(plain(value), plain(minValue)))) return { reason: 'min' };
	if (maxValue && values.some((value) => isBefore(plain(maxValue), plain(value)))) return { reason: 'max' };
	return false;
}

/** Tells the app of a mistake once, each time there is a new one. */
export function tellMistakes(get, props) {
	$effect(() => {
		const wrong = get();
		if (wrong) props.onInvalid?.(wrong.reason, wrong.message);
	});
}

export class FieldState {
	/** The parts as they are typed. */
	typed = $state.raw({});
	/** Only counts where the hours go to twelve. */
	period = $state('AM');
	#sent;

	/**
	 * @param props what the root was given; read anew each time, and `value` and `placeholder` can be set
	 * @param {boolean} isTime
	 * @param {Segments} segments
	 */
	constructor(props, isTime, segments) {
		this.props = props;
		this.isTime = isTime;
		this.segments = segments;
		this.#sent = props.value;
		this.#read(props.value);
		$effect.pre(() => {
			const { value } = props;
			if (value === this.#sent) return;
			this.#sent = value;
			this.#read(value);
		});
		let seen;
		$effect.pre(() => {
			const { value } = props;
			if (value && value !== seen && props.placeholder !== value) props.placeholder = value;
			seen = value;
		});
	}

	format = $derived.by(() => dateFormat(this.props.locale));
	hour12 = $derived.by(() => (this.props.hourCycle ? this.props.hourCycle === 12 : this.format.hour12));
	/** Which parts there are. */
	names = $derived.by(() => {
		const { granularity, placeholder } = this.props;
		const finest = granularity ?? (this.isTime || hasTime(placeholder) ? 'minute' : 'day');
		return [...(this.isTime ? [] : DATE_PARTS), ...(FINER[finest] ?? [])];
	});

	#wrong = $derived.by(() => mistake(this.props, [this.props.value], this.props.value, this.isTime));
	get wrong() {
		return this.#wrong;
	}
	isInvalid = $derived.by(() => Boolean(this.props.isInvalid || this.#wrong));

	/** What the segments show, in the order the language has them: `{ part, value }`. */
	contents = $derived.by(() => {
		const { value, placeholder } = this.props;
		const at = value ?? placeholder;
		const options = this.isTime ? {} : { year: 'numeric', month: '2-digit', day: '2-digit' };
		for (const name of this.names) if (TIME_PARTS.includes(name)) options[name] = '2-digit';
		if (options.hour) options.hour12 = this.hour12;
		const moment = { year: at.year ?? 2020, month: at.month ?? 1, day: at.day ?? 1, minute: at.minute, second: at.second };
		// Its hour only says which half of the day it is.
		moment.hour = this.period === 'PM' ? 13 : 1;
		const shown = this.format.parts(moment, options).map(({ type, value: text }) => {
			if (!this.names.includes(type)) return { part: type, value: text };
			return { part: type, value: this.typed[type]?.text ?? emptyText(type, this.format.locale) };
		});
		if (at instanceof ZonedDateTime && options.hour && !this.props.hideTimeZone) shown.push({ part: 'literal', value: ' ' }, { part: 'timeZoneName', value: zoneText(at) });
		return shown;
	});

	isReadonly = (name) => Boolean(this.props.readonly || this.props.readonlySegments?.includes(name));

	#limits(name) {
		return limits(name, {
			month: numberOf(this.typed.month?.text ?? null), year: numberOf(this.typed.year?.text ?? null),
			placeholder: this.props.placeholder, hour12: this.hour12
		});
	}

	// ── value and parts ──────────────────────────────────────────

	/** Shows a value, but for the part being typed. */
	#read(value, except) {
		const typed = {};
		for (const name of [...DATE_PARTS, ...TIME_PARTS]) {
			const was = this.typed[name] ?? emptyPart();
			if (name === except) typed[name] = was;
			else if (value?.[name] === undefined) typed[name] = emptyPart();
			else typed[name] = { ...emptyPart(), fresh: was.fresh, text: written(name, name === 'hour' ? shownHour(value.hour, this.hour12) : value[name]) };
		}
		this.typed = typed;
		if (value?.hour !== undefined) this.period = value.hour < 12 ? 'AM' : 'PM';
	}

	#whole() {
		let date = this.props.placeholder;
		// The day last, as it has to fit the month.
		for (const name of this.names) {
			const number = numberOf(this.typed[name].text);
			if (number === null) return undefined;
			if (number === 0 && (DATE_PARTS.includes(name) || (name === 'hour' && this.hour12))) return undefined;
			if (name === 'year') date = date.set({ day: 1, year: number });
			else date = date.set({ [name]: name === 'hour' ? realHour(number, this.period, this.hour12) : number });
		}
		return date;
	}

	#changed(name) {
		const value = this.#whole();
		const before = this.props.value;
		if (value ? before && value.compare(before) === 0 : !before) return;
		this.#sent = value;
		// A 31st may have become a 28th.
		if (value) this.#read(value, name);
		this.props.value = value;
	}

	#set(name, part) {
		this.typed = { ...this.typed, [name]: part };
		if (name === 'month' && part.text !== null && this.typed.day.text !== null) {
			const [, last] = this.#limits('day');
			if (numberOf(this.typed.day.text) > last) this.typed = { ...this.typed, day: { ...this.typed.day, text: written('day', last) } };
		}
		this.#changed(name);
	}

	// ── keys ─────────────────────────────────────────────────────

	#step(name, by) {
		const { placeholder } = this.props;
		const { text } = this.typed[name];
		if (name === 'hour') {
			// Through the day, so that 11 AM is followed by 12 PM.
			const hour = text === null ? (this.props.value ?? placeholder).hour ?? 0
				: step(name, realHour(numberOf(text), this.period, this.hour12), by, [0, 23]);
			this.period = hour < 12 ? 'AM' : 'PM';
			return this.#set(name, { ...emptyPart(), fresh: true, text: written(name, shownHour(hour, this.hour12)) });
		}
		const number = text === null ? placeholder[name] ?? 0 : step(name, numberOf(text), by, this.#limits(name));
		this.#set(name, { ...emptyPart(), fresh: true, text: written(name, number) });
	}

	#setPeriod(period) {
		if (this.period === period) return;
		this.period = period;
		this.#changed('dayPeriod');
	}

	onkeydown(event, name, node) {
		const { key } = event;
		if (event.ctrlKey || event.metaKey || event.altKey || this.props.disabled) return;
		// Bits UI stops every key, as its segments are editable text. Escape and F5 are not ours.
		if (!/^(Arrow(Up|Down|Left|Right)|Backspace|[0-9ap])$/i.test(key)) return;
		event.preventDefault();
		if (key === 'ArrowRight') return this.segments.next(node);
		if (key === 'ArrowLeft') return this.segments.back(node);
		if (this.isReadonly(name) || name === 'timeZoneName') return;
		const by = key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0;
		if (name === 'dayPeriod') {
			if (by) this.#setPeriod(this.period === 'AM' ? 'PM' : 'AM');
			else if (key === 'Backspace') this.#setPeriod('AM');
			else if (/^[ap]$/i.test(key)) this.#setPeriod(key.toLowerCase() === 'a' ? 'AM' : 'PM');
		} else if (by) {
			this.#step(name, by);
		} else if (key === 'Backspace') {
			const { back, ...part } = eraseDigit(name, this.typed[name]);
			if (back) this.segments.back(node);
			else this.#set(name, part);
		} else if (/^[0-9]$/.test(key)) {
			const { next, ...part } = typeDigit(name, this.typed[name], key, this.#limits(name)[1]);
			this.#set(name, part);
			if (next) this.segments.next(node);
		}
	}

	/** A part that is left is done: "3" becomes "03", and the next digit starts it anew. */
	leave(name) {
		const part = this.typed[name];
		if (!part) return;
		const text = part.text === null || this.isReadonly(name) ? part.text : part.text.padStart(name === 'year' ? 4 : 2, '0');
		this.typed = { ...this.typed, [name]: { ...emptyPart(), text } };
	}

	// ── what the elements say ────────────────────────────────────

	shared = $derived.by(() => ({
		'aria-disabled': Boolean(this.props.disabled),
		'data-invalid': flag(this.isInvalid),
		'data-disabled': flag(this.props.disabled)
	}));

	about(name) {
		if (name === 'dayPeriod') {
			return { 'aria-label': 'AM/PM', 'aria-valuemin': 0, 'aria-valuemax': 12, 'aria-valuenow': this.period === 'PM' ? 12 : 0, 'aria-valuetext': this.period };
		}
		if (name === 'timeZoneName') return { role: 'textbox', 'aria-label': 'timezone, ' };
		const { text } = this.typed[name] ?? emptyPart();
		const [min, max] = this.#limits(name);
		const now = numberOf(text);
		let said = now === null ? 'Empty' : String(now);
		if (name === 'month' && now) said = `${now} - ${this.format.month(now, 'long')}`;
		if (name === 'hour' && this.hour12 && now !== null) said = `${now} ${this.period}`;
		return { 'aria-label': `${name}, `, 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': now ?? this.props.placeholder[name], 'aria-valuetext': said };
	}
}
