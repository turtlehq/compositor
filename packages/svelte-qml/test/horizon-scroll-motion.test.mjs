import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WHEEL_NOTCH_PX, WHEEL_MIN_MS, WHEEL_MAX_MS,
  classifyWheel, wheelShouldHandle, wheelDurationMs, sampleWheelScroll, retargetDestination
} from '../../../apps/compositor/src/motion/scroll-motion.js';

test('scroll motion: overflow gate and wheel classification', () => {
  assert.equal(wheelShouldHandle({ maxScroll: 0.4 }), false);
  assert.equal(wheelShouldHandle({ maxScroll: 1 }), true);
  const notch = classifyWheel({ deltaY: 120, deltaMode: 0 });
  assert.equal(notch.axis, 'y');
  assert.equal(notch.kind, 'notch');
  assert.equal(notch.deltaPx, WHEEL_NOTCH_PX);
  const line = classifyWheel({ deltaY: 3, deltaMode: 1 });
  assert.equal(line.deltaPx, WHEEL_NOTCH_PX);
  const touch = classifyWheel({ deltaY: 12.5, deltaMode: 0 });
  assert.equal(touch.kind, 'continuous');
  assert.equal(touch.deltaPx, 12.5);
  const smallInt = classifyWheel({ deltaY: 3, deltaMode: 0 });
  assert.equal(smallInt.kind, 'continuous');
  assert.equal(smallInt.deltaPx, 3);
  const smallX = classifyWheel({ deltaX: -4, deltaY: 0, deltaMode: 0 });
  assert.equal(smallX.axis, 'x');
  assert.equal(smallX.kind, 'continuous');
  assert.equal(smallX.deltaPx, -4);
  const shift = classifyWheel({ deltaX: 0, deltaY: -80, shiftKey: true, deltaMode: 0 });
  assert.equal(shift.axis, 'x');
  assert.equal(shift.deltaPx, -WHEEL_NOTCH_PX);
});

test('scroll motion: duration bounds, bezier sampling, pending destination retarget', () => {
  assert.equal(wheelDurationMs(40), WHEEL_MAX_MS);
  assert.equal(wheelDurationMs(500), WHEEL_MIN_MS);
  assert.ok(wheelDurationMs(120) >= WHEEL_MIN_MS && wheelDurationMs(120) <= WHEEL_MAX_MS);
  const start = sampleWheelScroll({ from: 0, to: 112, elapsedMs: 0, durationMs: 160 });
  assert.equal(start.x, 0);
  assert.equal(start.done, false);
  const end = sampleWheelScroll({ from: 0, to: 112, elapsedMs: 160, durationMs: 160 });
  assert.equal(end.x, 112);
  assert.equal(end.done, true);
  const mid = sampleWheelScroll({ from: 0, to: 112, elapsedMs: 80, durationMs: 160 });
  assert.ok(mid.x > 0 && mid.x < 112);
  // accumulating ticks and reversing subtracts from remaining travel
  let pending = retargetDestination({ current: 0, pending: 0, deltaPx: 112, maxScroll: 500 });
  assert.equal(pending, 112);
  pending = retargetDestination({ current: 40, pending, deltaPx: 112, maxScroll: 500 });
  assert.equal(pending, 224);
  pending = retargetDestination({ current: 80, pending, deltaPx: -112, maxScroll: 500 });
  assert.equal(pending, 112);
  assert.equal(retargetDestination({ current: 0, pending: 0, deltaPx: -112, maxScroll: 500 }), 0);
  assert.equal(retargetDestination({ current: 0, pending: 450, deltaPx: 112, maxScroll: 500 }), 500);
});
