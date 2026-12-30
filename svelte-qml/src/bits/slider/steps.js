// The values a slider can have: every `step` from `min`, or a list of them.

function decimals(number) {
	const [digits, exponent = '0'] = String(number).split('e');
	return Math.max(0, (digits.split('.')[1] ?? '').length - Number(exponent));
}

export class Steps {
	/** @param {number | number[]} step @param {number} min @param {number} max */
	constructor(step, min, max) {
		this.list = null;
		if (Array.isArray(step)) {
			this.list = [...new Set(step)].filter((value) => value >= min && value <= max).sort((a, b) => a - b);
			this.count = this.list.length;
			return;
		}
		if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(step) || step <= 0) {
			throw new Error(`Slider needs a finite min and max, and a step over 0. It got min=${min}, max=${max}, step=${step}.`);
		}
		this.step = step;
		this.min = min;
		this.places = Math.min(20, Math.max(decimals(step), decimals(min)));
		this.count = Math.max(1, Math.floor((max - min) / step + 1e-9) + 1);
	}

	at(index) {
		if (this.list) return this.list[index];
		return Number((this.min + index * this.step).toFixed(this.places));
	}

	/** The index nearest to a value. Halfway is the lower one. */
	near(value) {
		if (!this.list) return Math.max(0, Math.min(this.count - 1, Math.ceil((value - this.min) / this.step - 0.5 - 1e-9)));
		let best = 0;
		for (let i = 1; i < this.count; i++) if (Math.abs(this.list[i] - value) < Math.abs(this.list[best] - value)) best = i;
		return best;
	}

	snap(value) {
		return this.count ? this.at(this.near(value)) : value;
	}

	/** One step up or down. A value between two goes to the nearest first. */
	next(value, by) {
		const index = this.near(value);
		if (!this.count || this.at(index) !== value) return this.snap(value);
		return this.at(Math.max(0, Math.min(this.count - 1, index + by)));
	}

	all() {
		const out = [];
		for (let i = 0; i < this.count; i++) out.push(this.at(i));
		return out;
	}
}
