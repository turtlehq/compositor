import test from 'node:test';
import assert from 'node:assert/strict';
import {
	createEased,
	easedMoving,
	easedValue,
	aimEased,
	createEasedRect,
	easedRectMoving,
	aimEasedRect,
	sampleEasedRect
} from '../../../apps/compositor/src/motion/eased.js';
import { curveByName } from '../../../apps/compositor/src/motion/group-motion.js';

const linear = (t) => t;

test('aimEased eases along curve and settles cleanly at duration', () => {
	const e = createEased(0);
	const curve = curveByName('softEaseOut');

	assert.equal(aimEased(e, 100, 0, 200, curve, false), true);
	assert.equal(easedMoving(e, 100), true);
	assert.ok(Math.abs(easedValue(e, 100, curve) - 100 * curve(0.5)) < 1e-6);

	assert.equal(easedMoving(e, 200), false);
	assert.equal(easedValue(e, 200, curve), 100);
});

test('aimEased retargets mid-flight from current visual value without jumping', () => {
	const e = createEased(0);
	aimEased(e, 100, 0, 200, linear, false);

	// At t=100ms we are at 50; retarget to 200
	assert.equal(easedValue(e, 100, linear), 50);
	aimEased(e, 200, 100, 200, linear, false);
	assert.equal(e.from, 50);
	assert.equal(e.to, 200);
	assert.equal(e.start, 100);
	assert.equal(easedValue(e, 100, linear), 50);
	assert.equal(easedValue(e, 200, linear), 125);
	assert.equal(easedValue(e, 300, linear), 200);
});

test('aimEased snaps immediately when snap=true or durMs<=0', () => {
	const e = createEased(10);
	assert.equal(aimEased(e, 250, 50, 200, linear, true), false);
	assert.equal(easedMoving(e, 50), false);
	assert.equal(easedValue(e, 50, linear), 250);

	assert.equal(aimEased(e, 300, 60, 0, linear, false), false);
	assert.equal(easedValue(e, 60, linear), 300);
});

test('aimEased ignores sub-epsilon target noise', () => {
	const e = createEased(100);
	assert.equal(aimEased(e, 100.3, 10, 200, linear, false, 0.5), false);
	assert.equal(e.to, 100);
});

test('createEasedRect glides all 4 channels and retargets mid-flight', () => {
	const r = createEasedRect({ x: 0, y: 0, w: 100, h: 22 });
	assert.equal(aimEasedRect(r, { x: 100, y: 0, w: 200, h: 22 }, 0, 200, linear, false), true);
	assert.equal(easedRectMoving(r, 100), true);

	const mid = sampleEasedRect(r, 100, linear);
	assert.deepEqual(mid, { x: 50, y: 0, w: 150, h: 22 });

	// Reverse mid-flight back to origin
	aimEasedRect(r, { x: 0, y: 0, w: 100, h: 22 }, 100, 200, linear, false);
	assert.deepEqual(sampleEasedRect(r, 100, linear), { x: 50, y: 0, w: 150, h: 22 });
	assert.deepEqual(sampleEasedRect(r, 200, linear), { x: 25, y: 0, w: 125, h: 22 });
	assert.deepEqual(sampleEasedRect(r, 300, linear), { x: 0, y: 0, w: 100, h: 22 });
	assert.equal(easedRectMoving(r, 300), false);
});
