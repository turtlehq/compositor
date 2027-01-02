import test from 'node:test';
import assert from 'node:assert/strict';

function makeSignal() {
	const listeners = new Set();
	return {
		connect(fn) {
			listeners.add(fn);
		},
		disconnect(fn) {
			listeners.delete(fn);
		},
		emit(...args) {
			for (const fn of [...listeners]) fn(...args);
		}
	};
}

const created = { frame: 0, timers: 0 };
const frameAnimations = [];
const timers = [];

globalThis.Qt = {
	createQmlObject(qml) {
		if (/\bFrameAnimation \{/.test(qml)) {
			created.frame += 1;
			const fa = {
				kind: 'FrameAnimation',
				running: false,
				frameTime: 0,
				triggered: makeSignal(),
				start() {
					this.running = true;
				},
				stop() {
					this.running = false;
				},
				tick() {
					if (this.running) this.triggered.emit();
				}
			};
			frameAnimations.push(fa);
			return fa;
		}
		if (/\bTimer \{/.test(qml)) {
			created.timers += 1;
			const t = {
				kind: 'Timer',
				interval: 0,
				repeat: false,
				running: false,
				destroyed: false,
				triggered: makeSignal(),
				start() {
					this.running = true;
				},
				stop() {
					this.running = false;
				},
				fire() {
					if (!this.running) return;
					if (!this.repeat) this.running = false;
					this.triggered.emit();
				},
				destroy() {
					this.destroyed = true;
				}
			};
			timers.push(t);
			return t;
		}
		throw new Error('unexpected QML: ' + qml);
	}
};

const qt = await import('../src/qt.js');

const holder = { children: [] };
qt.setHolder(holder);

test('requestAnimationFrame ticks once per FrameAnimation frame, on one reused clock', () => {
	const seen = [];
	const id = qt.requestAnimationFrame((now) => seen.push(['a', typeof now]));
	assert.equal(created.frame, 1);
	assert.equal(frameAnimations[0].running, true);

	const fa = frameAnimations[0];
	fa.tick();
	assert.equal(seen.length, 1);
	assert.equal(seen[0][0], 'a');
	assert.equal(seen[0][1], 'number');
	// A one-shot callback is dropped after it runs, so the clock stops.
	assert.equal(fa.running, false);

	// Other ids are independent and a second request reuses the same FrameAnimation.
	let b = 0;
	let c = 0;
	const idB = qt.requestAnimationFrame(() => {
		b += 1;
	});
	qt.requestAnimationFrame(() => {
		c += 1;
	});
	assert.equal(created.frame, 1, 'no new FrameAnimation per request');
	assert.equal(fa.running, true);
	fa.tick();
	assert.equal(b, 1);
	assert.equal(c, 1);
	assert.equal(fa.running, false);
	assert.notEqual(id, idB);
});

test('callbacks requested during a frame run on the next frame; cancelled callbacks do not run', () => {
	const order = [];
	let next = 0;
	const fa = frameAnimations[0];
	qt.requestAnimationFrame(() => {
		order.push('first');
		next = qt.requestAnimationFrame(() => order.push('next-frame'));
	});
	const cancelled = qt.requestAnimationFrame(() => order.push('cancelled'));
	qt.cancelAnimationFrame(cancelled);
	fa.tick();
	assert.deepEqual(order, ['first']);
	assert.equal(fa.running, true, 'a frame queued during dispatch keeps the clock running');
	fa.tick();
	assert.deepEqual(order, ['first', 'next-frame']);
	assert.equal(fa.running, false);
	assert.ok(next > cancelled);
});

test('a throwing rAF callback does not stop later callbacks', (t) => {
	const log = t.mock.method(console, 'error', () => {});
	const ran = [];
	holder._sqErrors = 0;
	holder._sqErrorMessages = [];
	const fa = frameAnimations[0];
	qt.requestAnimationFrame(() => {
		throw new Error('boom');
	});
	qt.requestAnimationFrame(() => ran.push('after'));
	fa.tick();
	assert.deepEqual(ran, ['after']);
	assert.equal(log.mock.callCount(), 1);
	assert.equal(holder._sqErrors, 1);
});

test('setTimeout reuses pooled QML Timers instead of creating one per call', () => {
	timers.length = 0;
	const before = created.timers;
	const first = [];
	const id = qt.setTimeout(() => first.push(qt), 5, 1, 2);
	assert.equal(created.timers, before + 1);
	const t = timers[timers.length - 1];
	assert.equal(t.interval, 5);
	assert.equal(t.repeat, false);
	assert.equal(t.running, true);
	t.fire();
	assert.equal(t.running, false);
	assert.equal(first.length, 1);

	// Reuse: several sequential timeouts should not compile new QML objects.
	for (let i = 0; i < 5; i++) {
		let fired = 0;
		const timerId = qt.setTimeout(() => fired++, 1);
		const pooled = timers[timers.length - 1];
		assert.equal(pooled.interval, 1);
		pooled.fire();
		assert.equal(fired, 1);
		qt.clearTimeout(timerId);
	}
	assert.equal(created.timers, before + 1, 'Timer QML object compiled once and reused');

	// Cancelling a pending timeout returns it to the pool and never fires it.
	let late = 0;
	const pending = qt.setTimeout(() => late++, 10);
	qt.clearTimeout(pending);
	assert.equal(late, 0);
	assert.equal(timers[timers.length - 1].running, false);

	// clearAllTimers stops repeating timers and pending frames.
	let ticks = 0;
	qt.setInterval(() => ticks++, 10);
	qt.requestAnimationFrame(() => {});
	qt.clearAllTimers();
	const fa = frameAnimations[0];
	fa.tick();
	assert.equal(ticks, 0);
	assert.equal(fa.running, false);
	assert.ok(id > 0);
});

test('restart after clearAllTimers creates fresh clock and timers on the same holder', () => {
	const timersBefore = created.timers;
	const framesBefore = created.frame;
	const pooled = qt.setTimeout(() => {}, 5);
	const pooledTimer = timers[timers.length - 1];
	pooledTimer.fire();
	qt.requestAnimationFrame(() => {});
	const staleFa = frameAnimations[frameAnimations.length - 1];
	qt.clearAllTimers();
	assert.equal(staleFa.running, false);
	assert.equal(pooledTimer.destroyed, true, 'pooled Timer is freed on teardown');

	// App.stop() destroys every child of parking; the next start reuses the same Item.
	let fired = 0;
	qt.setTimeout(() => {
		fired += 1;
	}, 1);
	const freshTimer = timers[timers.length - 1];
	assert.notEqual(freshTimer, pooledTimer);
	assert.equal(created.timers, timersBefore + 2);
	freshTimer.fire();
	assert.equal(fired, 1);

	let ran = 0;
	qt.requestAnimationFrame(() => {
		ran += 1;
	});
	const freshFa = frameAnimations[frameAnimations.length - 1];
	assert.notEqual(freshFa, staleFa);
	assert.equal(created.frame, framesBefore + 2);
	assert.equal(freshFa.running, true);
	freshFa.tick();
	assert.equal(ran, 1);
	assert.ok(pooled > 0);
});
