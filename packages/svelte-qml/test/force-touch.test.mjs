import test from 'node:test';
import assert from 'node:assert/strict';
import {
	FORCE_DRAG_MAX_MOVE_PX,
	createForceDrag,
	forceTouchAvailable,
	onDeepPress,
	onDeepRelease,
	watchForceTouch
} from '../src/force-touch.js';

test('deep press within maxPreDragPx starts one drag and holds until pointer up', () => {
	const starts = [];
	const drag = createForceDrag({ onStart: (info) => starts.push(info) });

	drag.pointerDown(100, 100);
	drag.pointerMove(110, 104);
	assert.equal(drag.pressure(0.6, 1), false);
	assert.equal(starts.length, 0);

	assert.equal(drag.pressure(1, 2), true);
	assert.equal(starts.length, 1);
	assert.deepEqual(starts[0], { x: 110, y: 104, pressure: 1, stage: 2 });
	assert.equal(drag.dragging, true);

	// Pressure relaxing does not drop the drag; pointer up does.
	assert.equal(drag.pressure(0.2, 1), false);
	assert.equal(drag.dragging, true);
	drag.pointerUp();
	assert.equal(drag.dragging, false);
});

test('moving past the guard before the deep click does not start a drag', () => {
	const starts = [];
	const drag = createForceDrag({ onStart: (info) => starts.push(info) });
	drag.pointerDown(0, 0);
	drag.pointerMove(FORCE_DRAG_MAX_MOVE_PX + 1, 0);
	assert.equal(drag.pressure(1, 2), false);
	assert.equal(drag.dragging, false);
	assert.equal(starts.length, 0);
});

test('a deep press without pointer down, or a second stage 2, does nothing', () => {
	const starts = [];
	const drag = createForceDrag({ onStart: (info) => starts.push(info) });
	assert.equal(drag.pressure(1, 2), false);

	drag.pointerDown(0, 0);
	drag.pressure(0.3, 1);
	assert.equal(drag.pressure(1, 2), true);
	assert.equal(drag.pressure(1, 2), false);
	assert.equal(starts.length, 1);

	drag.pointerUp();
	drag.pointerDown(0, 0);
	assert.equal(drag.pressure(1, 2), true);
	assert.equal(starts.length, 2);
});

test('watchForceTouch broadcasts deep press and release, and detaches', () => {
	const prevQt = globalThis.Qt;
	let created = null;
	const handlers = { deepPress: new Set(), deepRelease: new Set() };
	const bridge = {
		available: true,
		destroyed: false,
		deepPress: {
			connect: (fn) => handlers.deepPress.add(fn),
			disconnect: (fn) => handlers.deepPress.delete(fn)
		},
		deepRelease: {
			connect: (fn) => handlers.deepRelease.add(fn),
			disconnect: (fn) => handlers.deepRelease.delete(fn)
		},
		destroy() {
			this.destroyed = true;
		}
	};
	globalThis.Qt = {
		createQmlObject(qml, parent, name) {
			created = { qml, parent, name };
			return bridge;
		}
	};
	const deep = [];
	const release = [];
	const offDeep = onDeepPress(() => deep.push('deep'));
	const offRelease = onDeepRelease(() => release.push('release'));
	try {
		const stage = {};
		const stop = watchForceTouch(stage);
		assert.equal(created.parent, stage);
		assert.match(created.qml, /ForceTouch/);
		assert.equal(forceTouchAvailable(), true);

		for (const fn of handlers.deepPress) fn();
		for (const fn of handlers.deepRelease) fn();
		assert.deepEqual(deep, ['deep']);
		assert.deepEqual(release, ['release']);

		stop();
		assert.equal(bridge.destroyed, true);
		assert.equal(forceTouchAvailable(), false);
		assert.equal(handlers.deepPress.size, 0);
		assert.equal(handlers.deepRelease.size, 0);
	} finally {
		offDeep();
		offRelease();
		globalThis.Qt = prevQt;
	}
});

test('watchForceTouch stays off with --no-haptic', () => {
	const prevQt = globalThis.Qt;
	let calls = 0;
	globalThis.Qt = {
		application: { arguments: ['--no-haptic'] },
		createQmlObject() {
			calls += 1;
			return {};
		}
	};
	try {
		const stop = watchForceTouch({});
		assert.equal(calls, 0);
		assert.equal(forceTouchAvailable(), false);
		assert.equal(typeof stop, 'function');
		stop();
	} finally {
		globalThis.Qt = prevQt;
	}
});

test('watchForceTouch drops an unavailable bridge', () => {
	const prevQt = globalThis.Qt;
	const bridge = {
		available: false,
		destroyed: false,
		destroy() {
			this.destroyed = true;
		}
	};
	globalThis.Qt = { createQmlObject: () => bridge };
	try {
		const stop = watchForceTouch({});
		assert.equal(bridge.destroyed, true);
		assert.equal(forceTouchAvailable(), false);
		assert.equal(typeof stop, 'function');
		stop();
	} finally {
		globalThis.Qt = prevQt;
	}
});
