import test from 'node:test';
import assert from 'node:assert/strict';
import {
	WORKSPACE_SLIDE_MS,
	easeOutCirc,
	outExpo,
	slideFrame,
	slidePlan
} from '../../../apps/compositor/src/motion/workspace-motion.js';
import { TAB_GEOMETRY_MS, GROUP_SWITCH_MS } from '../../../apps/compositor/src/motion/group-motion.js';

test('workspace slide shares the tab geometry duration', () => {
	assert.equal(WORKSPACE_SLIDE_MS, TAB_GEOMETRY_MS);
	assert.equal(WORKSPACE_SLIDE_MS, GROUP_SWITCH_MS);
});

test('outExpo clamps and matches the brand Out Expo curve', () => {
	assert.equal(easeOutCirc(-1), 0);
	assert.equal(easeOutCirc(0), 0);
	assert.equal(easeOutCirc(1), 1);
	assert.equal(easeOutCirc(2), 1);
	assert.ok(Math.abs(easeOutCirc(0.5) - Math.sqrt(0.75)) < 1e-12);
	assert.ok(easeOutCirc(0.25) < easeOutCirc(0.75));
});

test('slidePlan idle switch chooses direction and adjacent incoming', () => {
	assert.deepEqual(slidePlan({ activeIndex: 0, incomingX: 0, nextIndex: 1 }), {
		dir: 1,
		outgoingStartX: 0,
		incomingStartX: 1,
		outgoingEndX: -1,
		incomingEndX: 0
	});
	assert.deepEqual(slidePlan({ activeIndex: 2, incomingX: 0, nextIndex: 0 }), {
		dir: -1,
		outgoingStartX: 0,
		incomingStartX: -1,
		outgoingEndX: 1,
		incomingEndX: 0
	});
});

test('slidePlan gap keeps a constant separation between cards through the slide', () => {
	const gap = 0.02
	const plan = slidePlan({ activeIndex: 0, incomingX: 0, nextIndex: 1, gap })
	assert.equal(plan.incomingStartX, 1 + gap)
	assert.equal(plan.outgoingEndX, -(1 + gap))
	for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
		const frame = slideFrame({
			startIncomingX: plan.incomingStartX,
			startOutgoingX: plan.outgoingStartX,
			endOutgoingX: plan.outgoingEndX,
			elapsedMs: WORKSPACE_SLIDE_MS * fraction
		})
		assert.ok(Math.abs(frame.incomingX - frame.outgoingX - (1 + gap)) < 1e-12)
	}
	const retarget = slidePlan({ activeIndex: 1, incomingX: 0.5, nextIndex: 2, gap })
	assert.equal(retarget.incomingStartX, 0.5 + 1 + gap)
	for (const fraction of [0, 0.5, 1]) {
		const frame = slideFrame({
			startIncomingX: retarget.incomingStartX,
			startOutgoingX: retarget.outgoingStartX,
			endOutgoingX: retarget.outgoingEndX,
			elapsedMs: WORKSPACE_SLIDE_MS * fraction
		})
		assert.ok(Math.abs(frame.incomingX - frame.outgoingX - (1 + gap)) < 1e-12)
	}
});

test('slidePlan retarget promotes current incoming at its sampled x without a jump', () => {
	const forward = slidePlan({ activeIndex: 1, incomingX: 0.5, nextIndex: 2 });
	assert.equal(forward.dir, 1);
	assert.equal(forward.outgoingStartX, 0.5);
	assert.equal(forward.incomingStartX, 1.5);
	assert.equal(forward.outgoingEndX, -1);

	const reverse = slidePlan({ activeIndex: 1, incomingX: 0.5, nextIndex: 0 });
	assert.equal(reverse.dir, -1);
	assert.equal(reverse.outgoingStartX, 0.5);
	assert.equal(reverse.incomingStartX, -0.5);
	assert.equal(reverse.outgoingEndX, 1);
});

test('slideFrame samples both layers with Out Expo and settles at 170ms', () => {
	assert.equal(WORKSPACE_SLIDE_MS, 170);
	const start = slideFrame({
		startIncomingX: 1,
		startOutgoingX: 0,
		endOutgoingX: -1,
		elapsedMs: 0
	});
	assert.equal(start.incomingX, 1);
	assert.equal(start.outgoingX, 0);
	assert.equal(start.done, false);

	const mid = slideFrame({
		startIncomingX: 1,
		startOutgoingX: 0,
		endOutgoingX: -1,
		elapsedMs: WORKSPACE_SLIDE_MS / 2
	});
	const p = outExpo(0.5);
	assert.ok(Math.abs(mid.incomingX - (1 - p)) < 1e-12);
	assert.ok(Math.abs(mid.outgoingX - -p) < 1e-12);
	assert.equal(mid.done, false);

	const end = slideFrame({
		startIncomingX: 1,
		startOutgoingX: 0,
		endOutgoingX: -1,
		elapsedMs: WORKSPACE_SLIDE_MS,
		durationMs: WORKSPACE_SLIDE_MS
	});
	assert.equal(end.incomingX, 0);
	assert.equal(end.outgoingX, -1);
	assert.equal(end.done, true);
});

test('retarget frame starts continuously from the previous incoming position', () => {
	const plan = slidePlan({ activeIndex: 1, incomingX: 0.5, nextIndex: 2 });
	const first = slideFrame({
		startIncomingX: plan.incomingStartX,
		startOutgoingX: plan.outgoingStartX,
		endOutgoingX: plan.outgoingEndX,
		elapsedMs: 0
	});
	assert.equal(first.outgoingX, 0.5);
	assert.equal(first.incomingX, 1.5);
	const later = slideFrame({
		startIncomingX: plan.incomingStartX,
		startOutgoingX: plan.outgoingStartX,
		endOutgoingX: plan.outgoingEndX,
		elapsedMs: 100
	});
	assert.ok(later.outgoingX < first.outgoingX, 'outgoing keeps moving left from its sampled x');
	assert.ok(later.incomingX < first.incomingX, 'incoming keeps moving toward 0');
});
