import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUP_SWITCH_MS, TAB_GEOMETRY_MS, HOVER_MS, snappy, outExpo, softEaseOut, curveByName,
  groupSlidePlan, sampleGroupSlide, retargetGroupSlide, shouldSnapLayout
} from '../../../apps/compositor/src/motion/group-motion.js';

test('group motion: 170ms tokens and Snappy/Out Expo curve endpoints', () => {
  assert.equal(GROUP_SWITCH_MS, 170);
  assert.equal(TAB_GEOMETRY_MS, 170);
  assert.equal(GROUP_SWITCH_MS, TAB_GEOMETRY_MS);
  assert.equal(HOVER_MS, 140);
  assert.equal(softEaseOut(0), 0);
  assert.equal(softEaseOut(1), 1);
  assert.ok(snappy(0.5) > 0.8 && snappy(0.5) < 1);
  assert.ok(outExpo(0.5) > 0.8 && outExpo(0.5) < 1);
  assert.ok(curveByName('tab')(0.5) > 0.8);
  assert.ok(curveByName('layout')(0.5) > 0.8);
  assert.ok(curveByName('easeOutQuint')(0.5) > 0.5);
});

test('group motion: reveal-underneath outgoing-only slide', () => {
  const plan = groupSlidePlan({ fromIndex: 1, toIndex: 3, bodyWidth: 600 });
  assert.equal(plan.dir, 1);
  assert.equal(plan.outgoingFromX, 0);
  assert.equal(plan.outgoingToX, -600);
  assert.equal(plan.incomingX, 0);
  const start = sampleGroupSlide(plan, 0);
  assert.equal(start.outgoingX, 0);
  assert.equal(start.incomingX, 0);
  const mid = sampleGroupSlide(plan, GROUP_SWITCH_MS / 2);
  assert.ok(mid.outgoingX < 0 && mid.outgoingX > -600);
  assert.equal(mid.incomingX, 0);
  const end = sampleGroupSlide(plan, GROUP_SWITCH_MS);
  assert.equal(end.outgoingX, -600);
  assert.equal(end.done, true);
  const reverse = groupSlidePlan({ fromIndex: 3, toIndex: 1, bodyWidth: 600 });
  assert.equal(reverse.dir, -1);
  assert.equal(reverse.outgoingToX, 600);
  const instant = sampleGroupSlide(plan, 0, 0);
  assert.equal(instant.done, true);
  assert.equal(instant.outgoingX, -600);
});

test('group motion: mid-flight cancel resets to a fresh plan and honors curve/duration', () => {
  const first = groupSlidePlan({ fromIndex: 0, toIndex: 2, bodyWidth: 500 });
  const mid = sampleGroupSlide(first, 85);
  assert.ok(mid.outgoingX < 0 && mid.outgoingX > -500);
  assert.equal(mid.done, false);
  // Rapid switch cancels the previous outgoing slide: the new plan starts at 0, not mid-flight x,
  // and flips direction from the same reveal-underneath base.
  const retarget = retargetGroupSlide({
    plan: first,
    elapsedMs: 85,
    fromIndex: 2,
    toIndex: 1,
    bodyWidth: 500
  });
  assert.equal(retarget.cancelled, true);
  assert.ok(retarget.outgoingX < 0 && retarget.outgoingX > -500);
  const next = retarget.next;
  const fresh = sampleGroupSlide(next, 0);
  assert.equal(fresh.outgoingX, 0);
  assert.equal(fresh.done, false);
  assert.equal(next.outgoingFromX, 0);
  assert.equal(next.dir, -1);
  assert.equal(next.outgoingToX, 500);
  // A completed slide is not reported as cancelled.
  assert.equal(retargetGroupSlide({ plan: first, elapsedMs: GROUP_SWITCH_MS, fromIndex: 0, toIndex: 1, bodyWidth: 500 }).cancelled, false);
  // Custom duration and curve (runtime settings path) apply.
  const quick = sampleGroupSlide(next, 225, 450, curveByName('quick'));
  assert.ok(quick.outgoingX > 0 && quick.outgoingX < 500);
  assert.equal(sampleGroupSlide(next, 450, 450, curveByName('quick')).done, true);
});

test('group motion: snap layout when width delta exceeds 0.5px', () => {
  assert.equal(shouldSnapLayout({ prevWidth: 400, nextWidth: 400.4 }), false);
  assert.equal(shouldSnapLayout({ prevWidth: 400, nextWidth: 401 }), true);
  assert.equal(shouldSnapLayout({ prevWidth: 400, nextWidth: 399.2 }), true);
});
