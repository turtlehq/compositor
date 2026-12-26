// Presence behavior (Phase 1B §6.1, bits-ui mount-managed surfaces).
// Defers unmount when `present` goes false until exit duration elapses.
// Exposes data-state + starting/ending style flags for CSS exit (TRL-126).

export class Presence {
	mounted = $state(false);
	/** @type {'open' | 'closed'} */
	state = $state('closed');
	startingStyle = $state(false);
	endingStyle = $state(false);
	_timer = null;
	_startTimer = null;

	constructor(initial = false, exitMs = 150) {
		this.exitMs = exitMs;
		this.mounted = Boolean(initial);
		this.state = initial ? 'open' : 'closed';
	}

	setPresent(present) {
		clearTimeout(this._timer);
		clearTimeout(this._startTimer);
		if (present) {
			this.endingStyle = false;
			this.mounted = true;
			this.state = 'open';
			this.startingStyle = true;
			this._startTimer = setTimeout(() => {
				this.startingStyle = false;
			}, 20);
		} else {
			this.startingStyle = false;
			this.state = 'closed';
			if (!this.mounted) return;
			if (this.exitMs <= 0) {
				this.mounted = false;
				this.endingStyle = false;
			} else {
				this.endingStyle = true;
				this._timer = setTimeout(() => {
					this.mounted = false;
					this.endingStyle = false;
				}, this.exitMs);
			}
		}
	}

	destroy() {
		clearTimeout(this._timer);
		clearTimeout(this._startTimer);
	}
}