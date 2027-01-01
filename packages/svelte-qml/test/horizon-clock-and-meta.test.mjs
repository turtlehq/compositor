import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../../../apps/compositor/src/model/clock-helpers.js';
import { resolveViewFavicon, resolveViewIcon, resolveViewTitle } from '../../../apps/compositor/src/model/view-meta.js';

test('createClock forwards to virtual clock and manages tracked timers', () => {
	let fakeNow = 1000;
	let nextTimerId = 1;
	const timeouts = new Map();
	const cleared = [];
	const frames = new Map();
	const cancelledFrames = [];

	const virtual = {
		now: () => fakeNow,
		requestAnimationFrame: (cb) => {
			const id = frames.size + 1;
			frames.set(id, cb);
			return id;
		},
		cancelAnimationFrame: (id) => {
			cancelledFrames.push(id);
			frames.delete(id);
		},
		setTimeout: (fn, ms) => {
			const id = nextTimerId++;
			timeouts.set(id, { fn, ms });
			return id;
		},
		clearTimeout: (id) => {
			cleared.push(id);
			timeouts.delete(id);
		}
	};

	const api = createClock(() => virtual);
	assert.equal(api.nowMs(), 1000);
	fakeNow = 1250;
	assert.equal(api.nowMs(), 1250);

	const rafId = api.requestFrame(() => {});
	api.cancelFrame(rafId);
	assert.deepEqual(cancelledFrames, [rafId]);

	let fired = 0;
	const t1 = api.scheduleTimer(() => { fired += 1; }, 50);
	const t2 = api.scheduleTimer(() => { fired += 10; }, 100);
	const t3 = api.scheduleTimer(() => { fired += 100; }, 150);

	// Fire t1 — should auto-remove from pendingTimers
	timeouts.get(t1).fn();
	assert.equal(fired, 1);

	// Cancel t2 explicitly
	api.cancelTimer(t2);
	assert.deepEqual(cleared, [t2]);

	// clearTimers should cancel only remaining t3
	api.clearTimers();
	assert.deepEqual(cleared, [t2, t3]);
	assert.equal(fired, 1);
});

test('createClock falls back to Date.now when no virtual clock is provided', () => {
	const api = createClock(() => null);
	const before = Date.now();
	const now = api.nowMs();
	const after = Date.now();
	assert.ok(now >= before && now <= after);
});

test('view-meta helpers resolve values and fall back cleanly', () => {
	assert.equal(resolveViewTitle({ v1: 'Editor' }, 'v1'), 'Editor');
	assert.equal(resolveViewTitle({ v1: 'Editor' }, 'v2'), 'v2');
	assert.equal(resolveViewTitle(undefined, 'v3'), 'v3');

	assert.equal(resolveViewIcon({ v1: 'terminal' }, 'v1'), 'terminal');
	assert.equal(resolveViewIcon({}, 'v2'), 'file');
	assert.equal(resolveViewIcon(null, 'v3'), 'file');

	assert.equal(resolveViewFavicon({ v1: 'https://example.com/fav.ico' }, 'v1'), 'https://example.com/fav.ico');
	assert.equal(resolveViewFavicon({}, 'v2'), '');
	assert.equal(resolveViewFavicon(undefined, 'v3'), '');
});
