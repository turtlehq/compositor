import test from 'node:test';
import assert from 'node:assert/strict';
import { HAPTIC_KINDS, HAPTIC_MIN_GAP, createHaptics, hapticFor, tick, watchHaptics } from '../src/haptics.js';

test('haptic kinds map to the same waves as the Quickshell controls', () => {
	assert.deepEqual(hapticFor('detent'), { wave: 'press', intensity: 30 });
	assert.deepEqual(hapticFor('home'), { wave: 'press', intensity: 70 });
	assert.deepEqual(hapticFor('stop'), { wave: 'deep', intensity: 80 });
	assert.deepEqual(hapticFor('toggle'), { wave: 'press', intensity: 60 });
	assert.deepEqual(hapticFor('unknown'), HAPTIC_KINDS.detent);
});

test('ticks are debounced by minGap and use the requested kind', () => {
	let now = 1000;
	const sent = [];
	const h = createHaptics({ pulse: (wave, intensity) => sent.push([wave, intensity]), now: () => now });

	assert.equal(h.available, true);
	assert.equal(h.tick('detent'), true);
	assert.deepEqual(sent, [['press', 30]]);

	now += HAPTIC_MIN_GAP - 1;
	assert.equal(h.tick('deep'), false);
	assert.equal(sent.length, 1);

	now += 1;
	assert.equal(h.tick('home'), true);
	assert.deepEqual(sent[1], ['press', 70]);

	now += HAPTIC_MIN_GAP;
	assert.equal(h.tick('toggle'), true);
	assert.deepEqual(sent[2], ['press', 60]);

	now += HAPTIC_MIN_GAP;
	assert.equal(h.tick('stop'), true);
	assert.deepEqual(sent[3], ['deep', 80]);

	h.reset();
	assert.equal(h.tick('detent'), true);
});

test('no pulse or disabled means no ticks', () => {
	const sent = [];
	const off = createHaptics({ pulse: () => sent.push('tick') });
	off.setPulse(null);
	assert.equal(off.available, false);
	assert.equal(off.tick(), false);

	off.setPulse(() => sent.push('tick'));
	assert.equal(off.available, true);
	off.setEnabled(false);
	assert.equal(off.available, false);
	assert.equal(off.tick(), false);
	assert.deepEqual(sent, []);
});

test('watchHaptics attaches an available bridge and detaches on stop', () => {
	const prevQt = globalThis.Qt;
	const calls = [];
	const bridge = {
		available: true,
		destroyed: false,
		pulse(wave, intensity) {
			calls.push([wave, intensity]);
			return true;
		},
		destroy() {
			this.destroyed = true;
		}
	};
	let created = null;
	globalThis.Qt = {
		application: { arguments: ['qml', 'main.qml'] },
		createQmlObject(qml, parent, name) {
			created = { qml, parent, name };
			return bridge;
		}
	};
	try {
		const stage = {};
		const stop = watchHaptics(stage);
		assert.match(created.qml, /import SvelteQml\.Haptic/);
		assert.equal(created.parent, stage);
		assert.equal(tick('toggle'), true);
		assert.deepEqual(calls, [['press', 60]]);
		stop();
		assert.equal(bridge.destroyed, true);
		assert.equal(tick('toggle'), false);
	} finally {
		if (prevQt === undefined) delete globalThis.Qt;
		else globalThis.Qt = prevQt;
	}
});

test('watchHaptics stays off with --no-haptic or an unavailable bridge', () => {
	const prevQt = globalThis.Qt;
	let created = 0;
	try {
		globalThis.Qt = {
			application: { arguments: ['qml', 'main.qml', '--', '--no-haptic'] },
			createQmlObject() {
				created++;
				return null;
			}
		};
		watchHaptics({})();
		assert.equal(created, 0);

		let destroyed = false;
		globalThis.Qt = {
			application: { arguments: ['qml', 'main.qml'] },
			createQmlObject() {
				created++;
				return { available: false, destroy: () => (destroyed = true) };
			}
		};
		watchHaptics({})();
		assert.equal(created, 1);
		assert.equal(destroyed, true);
		assert.equal(tick('detent'), false);
	} finally {
		if (prevQt === undefined) delete globalThis.Qt;
		else globalThis.Qt = prevQt;
	}
});
