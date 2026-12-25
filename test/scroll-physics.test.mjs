import test from 'node:test';
import assert from 'node:assert/strict';
import {
	createElasticScroller,
	resolveTuning,
	stretchFor,
	LIBRARY_WHEEL_STEP,
	Phase,
	Modifier
} from '../src/scroll-physics.js';

// A scroll view 400px tall over 2000px of content, vertical only by default.
function view({ height = 400, content = 2000, width = 300, contentWidth = 300, x = false, y = true, tuning } = {}) {
	const v = {
		pos: { x: 0, y: 0 },
		stretch: { x: 0, y: 0 },
		framesRequested: 0,
		flicksCancelled: 0
	};
	v.scroller = createElasticScroller({
		enabled: (a) => (a === 'x' ? x : y),
		bounds: (a) => ({ min: 0, max: a === 'y' ? content - height : contentWidth - width }),
		viewport: (a) => (a === 'y' ? height : width),
		position: (a) => v.pos[a],
		setPosition: (a, value) => { v.pos[a] = value; },
		setStretch: (a, px) => { v.stretch[a] = px; },
		cancelFlick: () => { v.flicksCancelled++; },
		startFrames: () => { v.framesRequested++; }
	}, tuning ?? resolveTuning());
	return v;
}

// Run frames at 60 Hz until the scroller settles (or a cap), from time `now`.
function settle(v, now, maxFrames = 600) {
	let t = now;
	let frames = 0;
	while (frames < maxFrames) {
		t += 1000 / 60;
		frames++;
		if (!v.scroller.frame(1 / 60, t)) break;
	}
	return { frames, t };
}

// A touchpad swipe: begin, `steps` updates of `pixelY` each 8ms apart, end.
function swipe(v, pixelY, steps, start = 1000, { end = true, pixelX = 0 } = {}) {
	let t = start;
	v.scroller.wheel({ phase: Phase.begin, now: t });
	for (let i = 0; i < steps; i++) {
		t += 8;
		v.scroller.wheel({ phase: Phase.update, pixelY, pixelX, now: t });
	}
	if (end) {
		t += 8;
		v.scroller.wheel({ phase: Phase.end, now: t });
	}
	return t;
}

test('tuning: library defaults', () => {
	const t = resolveTuning();
	assert.equal(t.wheelStep, LIBRARY_WHEEL_STEP);
	assert.equal(t.speedMultiplier, 1.75);
	assert.equal(t.friction, 2);
	assert.equal(t.stretchCoefficient, 0.55);
	assert.equal(t.reboundDuration, 280);
	assert.equal(t.maxFlickSpeed, 4800);
	assert.equal(t.reboundEasing, 'outCubic');
	assert.equal(t.fixedLimit, false);
});

test('tuning: reads turtle-scroll.json keys with the library clamps', () => {
	const t = resolveTuning({ scrollSpeedMultiplier: 4, frictionPerSecond: 1, reboundDurationMs: 5000, maxFlickSpeedPxPerSecond: 'fast' });
	assert.equal(t.speedMultiplier, 4);
	assert.equal(t.friction, 1);
	assert.equal(t.reboundDuration, 800, 'clamped to the library maximum');
	assert.equal(t.maxFlickSpeed, 4800, 'non-numbers fall back');
	const fixed = resolveTuning({ edgeStretchModel: 'fixedLimit', stretchLimitPx: 64, stretchCoefficient: 0.2 });
	assert.equal(fixed.fixedLimit, true);
	assert.equal(fixed.stretchCoefficient, 1, 'fixedLimit ignores the coefficient, as the library does');
	assert.equal(fixed.stretchLimit, 64);
});

test('stretch: asymptotic, never reaching the edge distance', () => {
	const t = resolveTuning();
	assert.equal(stretchFor(0, 400, t), 0);
	const small = stretchFor(10, 400, t);
	assert.ok(small > 5 && small < 5.5, `small pulls move about 0.55x (${small})`);
	const far = stretchFor(100000, 400, t);
	assert.ok(far > 390 && far < 400, `levels off just short of the viewport (${far})`);
	assert.equal(stretchFor(-50, 400, t), -stretchFor(50, 400, t));
});

test('mouse wheel: one notch glides one library step', () => {
	const v = view();
	v.pos.y = 500;
	assert.equal(v.scroller.wheel({ phase: Phase.none, angleY: -120, now: 0 }), true);
	assert.equal(v.pos.y, 500, 'nothing moves until frames run');
	const { frames } = settle(v, 0);
	assert.ok(Math.abs(v.pos.y - (500 + LIBRARY_WHEEL_STEP)) < 0.75, `ended at ${v.pos.y}`);
	assert.ok(frames > 5 && frames < 40, `a short glide, not a jump (${frames} frames)`);
	assert.equal(v.stretch.y, 0);
});

test('mouse wheel: notches accumulate, and stop at the end without stretching', () => {
	const v = view();
	v.pos.y = 1500;
	for (let i = 0; i < 5; i++) v.scroller.wheel({ phase: Phase.none, angleY: -120, now: i });
	settle(v, 10);
	assert.ok(Math.abs(v.pos.y - 1600) < 1e-6, `ended at ${v.pos.y}`);
	assert.equal(v.scroller.state('y').pull, 0);
});

test('touchpad: content follows the fingers at the speed multiplier', () => {
	const v = view();
	v.pos.y = 800;
	swipe(v, -10, 5, 1000, { end: false });
	assert.equal(v.pos.y, 800 + 5 * 10 * 1.75);
});

test('touchpad: pulling past the top stretches, then rebounds on release', () => {
	const v = view();
	const t = swipe(v, 20, 10, 1000, { end: false });
	const { pull } = v.scroller.state('y');
	assert.equal(pull, 10 * 20 * 1.75, 'all of the motion went into the pull');
	assert.ok(v.stretch.y > 0 && v.stretch.y < 400 * 0.55);
	assert.equal(v.pos.y, 0);
	// Fingers stop, then lift: no momentum, so the rebound curve runs.
	v.scroller.wheel({ phase: Phase.end, now: t + 200 });
	const { frames } = settle(v, t + 200);
	assert.equal(v.stretch.y, 0);
	assert.ok(Math.abs(frames - 280 / (1000 / 60)) <= 2, `rebound took the library's 280ms (${frames} frames)`);
});

test('touchpad: a flick coasts with friction and stops on its own', () => {
	const v = view({ content: 20000 });
	v.pos.y = 1000;
	const t = swipe(v, -30, 6);
	const after = v.pos.y;
	const { speed } = v.scroller.state('y');
	assert.ok(speed < -1000, `released fast (${speed})`);
	settle(v, t, 2000);
	const coasted = v.pos.y - after;
	// Exponential decay covers speed / friction, less the tail cut at 18 px/s.
	const expected = (-speed) / 2;
	assert.ok(coasted > expected * 0.95 && coasted < expected * 1.01, `coasted ${coasted}, expected ~${expected}`);
	assert.equal(v.scroller.state('y').coasting, false);
});

test('touchpad: a flick into the edge springs back to it', () => {
	const v = view();
	v.pos.y = 1400;
	const t = swipe(v, -40, 6);
	settle(v, t, 2000);
	assert.equal(v.pos.y, 1600);
	assert.equal(v.scroller.state('y').pull, 0);
	assert.equal(v.stretch.y, 0);
});

test('touchpad: fingers down stop a coast', () => {
	const v = view({ content: 20000 });
	v.pos.y = 1000;
	let t = swipe(v, -30, 6);
	for (let i = 0; i < 10; i++) v.scroller.frame(1 / 60, (t += 16));
	const caught = v.pos.y;
	v.scroller.wheel({ phase: Phase.begin, now: t });
	v.scroller.frame(1 / 60, t + 16);
	assert.equal(v.pos.y, caught);
	assert.equal(v.scroller.state('y').coasting, false);
});

test('phase-less touchpad (no begin/end): releases after the idle timeout', () => {
	const v = view({ content: 20000 });
	v.pos.y = 1000;
	let t = 1000;
	for (let i = 0; i < 6; i++) v.scroller.wheel({ phase: Phase.none, pixelY: -30, now: (t += 8) });
	assert.equal(v.scroller.state('y').gesture, 'mine');
	settle(v, t, 2000);
	assert.ok(v.pos.y > 1000 + 6 * 30 * 1.75 + 100, 'it coasted after the idle release');
	assert.equal(v.scroller.state('y').gesture, 'idle');
});

test('latching: a sideways gesture on a vertical view is left for an outer view', () => {
	const v = view();
	v.pos.y = 500;
	v.scroller.wheel({ phase: Phase.begin, now: 0 });
	assert.equal(v.scroller.wheel({ phase: Phase.update, pixelX: -12, now: 8 }), false);
	// Later vertical wobble in the same gesture still belongs to the outer view.
	assert.equal(v.scroller.wheel({ phase: Phase.update, pixelX: -12, pixelY: -3, now: 16 }), false);
	assert.equal(v.pos.y, 500);
	assert.equal(v.scroller.wheel({ phase: Phase.end, now: 24 }), false);
});

test('latching: once a view owns the gesture it keeps the sideways part too', () => {
	const v = view();
	v.pos.y = 500;
	v.scroller.wheel({ phase: Phase.begin, now: 0 });
	assert.equal(v.scroller.wheel({ phase: Phase.update, pixelY: -10, now: 8 }), true);
	assert.equal(v.scroller.wheel({ phase: Phase.update, pixelX: -10, now: 16 }), true);
	assert.equal(v.scroller.wheel({ phase: Phase.end, now: 24 }), true);
});

test('no overflow, or Ctrl held: the event falls through', () => {
	const short = view({ content: 300 });
	assert.equal(short.scroller.wheel({ phase: Phase.none, angleY: -120, now: 0 }), false);
	assert.equal(short.scroller.wheel({ phase: Phase.update, pixelY: -10, now: 8 }), false);
	const v = view();
	assert.equal(v.scroller.wheel({ phase: Phase.none, angleY: -120, modifiers: Modifier.control, now: 0 }), false);
});

test('two axes: horizontal views scroll, and Shift turns the wheel sideways', () => {
	const v = view({ x: true, y: false, contentWidth: 1200 });
	assert.equal(v.scroller.wheel({ phase: Phase.none, angleY: -120, now: 0 }), false, 'plain wheel goes to the page');
	assert.equal(v.scroller.wheel({ phase: Phase.none, angleY: -120, modifiers: Modifier.shift, now: 0 }), true);
	settle(v, 0);
	assert.ok(Math.abs(v.pos.x - LIBRARY_WHEEL_STEP) < 0.75);
	swipe(v, 0, 4, 1000, { end: false, pixelX: 15 });
	assert.ok(v.pos.x < LIBRARY_WHEEL_STEP);
});

test('page: a track click glides most of a viewport', () => {
	const v = view();
	v.scroller.page('y', 1);
	settle(v, 0);
	assert.ok(Math.abs(v.pos.y - 350) < 0.75, `ended at ${v.pos.y}`);
});

test('tuning updates apply to a live scroller', () => {
	const v = view();
	v.pos.y = 800;
	v.scroller.setTuning(resolveTuning({ scrollSpeedMultiplier: 4 }));
	swipe(v, -10, 1, 1000, { end: false });
	assert.equal(v.pos.y, 840);
});
