// Presence behavior (Phase 1B §6.1).
// Defers unmount when `present` transitions true -> false until exit
// transitions settle (default 150ms, or 0 for instant unmount).

export class Presence {
	mounted = $state(false);
	state = $state('closed');
	_timer = null;

	constructor(initial = false, exitMs = 150) {
		this.exitMs = exitMs;
		this.mounted = Boolean(initial);
		this.state = initial ? 'open' : 'closed';
	}

	setPresent(present) {
		clearTimeout(this._timer);
		if (present) {
			this.mounted = true;
			this.state = 'open';
		} else {
			this.state = 'closed';
			if (this.exitMs <= 0) {
				this.mounted = false;
			} else {
				this._timer = setTimeout(() => {
					this.mounted = false;
				}, this.exitMs);
			}
		}
	}

	destroy() {
		clearTimeout(this._timer);
	}
}
