import test from 'node:test';
import assert from 'node:assert/strict';
import {
	createTabSlideTrack,
	resolveTabMotion,
	sampleTabProgress,
	tabCloseFrame,
	tabEnterFrame,
	tabFlipFrame,
	tabContentTransitionFrame,
	tabSlideFrame,
	TAB_CONTENT_CROSSFADE_OFFSET_PX,
	retireFrame,
	recurveProgress,
	TAB_FLIP_THRESHOLD_PX,
	TAB_SLIDE_CLEANUP_GRACE_MS,
	TAB_CLOSE_CLEANUP_GRACE_MS,
	TAB_CLOSE_SCALE_DELTA,
	TAB_ENTER_SCALE,
	TAB_ENTER_OFFSET_PX,
	TAB_PILL_DRAG_OPACITY,
	TAB_PILL_OPACITY_MS,
	TAB_CLOSE_REVEAL_MS,
	PILL_FOLLOW_MS,
	RETIRE_DURATION_MS,
	RETIRE_SCALE,
	OVERFLOW_OPACITY_MS,
	OVERFLOW_TRANSFORM_MS,
	SHAKE_TRANSLATE_MS,
	SHAKE_RING_MS,
	SHAKE_AMPLITUDE_PX,
	REDUCED_TAB_MAX_MS,
	TAB_GEOMETRY_MS
} from '../../../apps/compositor/src/motion/tab-motion.js';
import { HOVER_MS, curveByName } from '../../../apps/compositor/src/motion/group-motion.js';

function makeClock() {
	let t = 0;
	let nextId = 1;
	const frames = new Map();
	const timers = new Map();
	return {
		now: () => t,
		requestFrame(cb) {
			const id = nextId++;
			frames.set(id, cb);
			return id;
		},
		cancelFrame(id) {
			frames.delete(id);
		},
		setTimeout(cb, ms) {
			const id = nextId++;
			timers.set(id, { cb, at: t + ms });
			return id;
		},
		clearTimeout(id) {
			timers.delete(id);
		},
		get frames() {
			return frames.size;
		},
		get timers() {
			return timers.size;
		},
		setTime(at) {
			t = at;
		},
		stepFrame(at) {
			t = at;
			const due = [...frames.values()];
			frames.clear();
			for (const cb of due) cb();
		},
		runTimers(at) {
			t = at;
			for (const [id, timer] of [...timers.entries()]) {
				if (timer.at <= t) {
					timers.delete(id);
					timer.cb();
				}
			}
		}
	};
}

function makeTrack(clock, calls = {}) {
	return createTabSlideTrack({
		now: clock.now,
		requestFrame: clock.requestFrame,
		cancelFrame: clock.cancelFrame,
		setTimeout: clock.setTimeout,
		clearTimeout: clock.clearTimeout,
		onChange: (slides) => calls.changes?.push(slides),
		onPublish: (slides) => calls.publishes?.push(new Map(slides))
	});
}

test('resolveTabMotion full defaults and configured durations', () => {
	const full = resolveTabMotion('full');
	assert.equal(full.durationMs, TAB_GEOMETRY_MS);
	assert.equal(full.closeMs, Math.round(TAB_GEOMETRY_MS * 0.8));
	assert.equal(full.curveName, 'snappy');
	assert.equal(full.hoverMs, HOVER_MS);
	assert.equal(full.snap, false);
	assert.equal(full.reduced, false);
	assert.equal(full.instant, false);

	const configured = resolveTabMotion('full', { tabGeometryMs: 240, tabCurve: 'outExpo', hoverMs: 0 });
	assert.equal(configured.durationMs, 240);
	assert.equal(configured.closeMs, 192);
	assert.equal(configured.curveName, 'outExpo');
	assert.equal(configured.curve(0.5), curveByName('outExpo')(0.5));
	assert.equal(configured.hoverMs, 0);

	const alias = resolveTabMotion('full', { tabGeometryMs: 200, tabCurve: 'easeTab' });
	assert.equal(alias.curveName, 'snappy');
	const perSurface = resolveTabMotion('full', { tabGeometryMs: 200, tabCurve: 'snappy' }, { curveName: 'outExpo' });
	assert.equal(perSurface.curveName, 'outExpo');
});

test('resolveTabMotion reduced clamps tab-local duration and disables hover', () => {
	const reduced = resolveTabMotion('reduced', { tabGeometryMs: 300 });
	assert.equal(reduced.reduced, true);
	assert.equal(reduced.durationMs, REDUCED_TAB_MAX_MS);
	assert.equal(reduced.closeMs, Math.round(REDUCED_TAB_MAX_MS * 0.8));
	assert.equal(reduced.snap, false);
	assert.equal(reduced.hoverMs, 0);

	const shorter = resolveTabMotion('reduced', { tabGeometryMs: 60 });
	assert.equal(shorter.durationMs, 60);
	assert.equal(shorter.closeMs, 48);

	const zero = resolveTabMotion('reduced', { tabGeometryMs: 0 });
	assert.equal(zero.durationMs, 0);
	assert.equal(zero.snap, true);
});

test('resolveTabMotion instant and none snap to zero duration', () => {
	for (const mode of ['instant', 'none']) {
		const m = resolveTabMotion(mode, { tabGeometryMs: 300 });
		assert.equal(m.durationMs, 0);
		assert.equal(m.closeMs, 0);
		assert.equal(m.snap, true);
		assert.equal(m.instant, true);
		assert.equal(m.hoverMs, 0);
	}
});

test('tab motion constants match the motion catalog', () => {
	assert.equal(TAB_FLIP_THRESHOLD_PX, 1);
	assert.equal(TAB_SLIDE_CLEANUP_GRACE_MS, 40);
	assert.equal(TAB_CLOSE_CLEANUP_GRACE_MS, 80);
	assert.equal(TAB_CLOSE_SCALE_DELTA, 0.14);
	assert.equal(TAB_ENTER_SCALE, 0.88);
	assert.equal(TAB_ENTER_OFFSET_PX, 6);
	assert.equal(TAB_PILL_DRAG_OPACITY, 0.35);
	assert.equal(TAB_PILL_OPACITY_MS, 110);
	assert.equal(TAB_CLOSE_REVEAL_MS, 110);
	assert.equal(PILL_FOLLOW_MS, 110);
	assert.equal(RETIRE_DURATION_MS, 150);
	assert.equal(RETIRE_SCALE, 0.96);
	assert.equal(OVERFLOW_OPACITY_MS, 150);
	assert.equal(OVERFLOW_TRANSFORM_MS, 160);
	assert.equal(SHAKE_TRANSLATE_MS, 280);
	assert.equal(SHAKE_RING_MS, 360);
	assert.equal(SHAKE_AMPLITUDE_PX, 6);
});

test('tab frames sample Snappy at midpoint and settle at duration', () => {
	const half = sampleTabProgress(85, 170, 'snappy');
	assert.equal(half.done, false);
	assert.equal(half.raw, 0.5);
	assert.equal(half.eased, curveByName('snappy')(0.5));

	const close = tabCloseFrame(85, 170);
	assert.equal(close.opacity, 1 - close.eased);
	assert.equal(close.scale, 1 - TAB_CLOSE_SCALE_DELTA * close.eased);
	const closeEnd = tabCloseFrame(170, 170);
	assert.equal(closeEnd.done, true);
	assert.equal(closeEnd.opacity, 0);
	assert.equal(closeEnd.scale, 1 - TAB_CLOSE_SCALE_DELTA);

	const enter = tabEnterFrame(0, 170);
	assert.equal(enter.opacity, 0);
	assert.equal(enter.scale, TAB_ENTER_SCALE);
	assert.equal(enter.translateX, -TAB_ENTER_OFFSET_PX);
	const enterEnd = tabEnterFrame(170, 170);
	assert.equal(enterEnd.opacity, 1);
	assert.equal(enterEnd.scale, 1);
	assert.equal(enterEnd.translateX, 0);

	const flip = tabFlipFrame(40, 85, 170);
	assert.equal(flip.dx, 40 * (1 - flip.eased));
	assert.equal(tabFlipFrame(40, 170, 170).dx, 0);
});

test('tab content crossfade nudges outgoing/incoming opposite tab direction', () => {
	const off = 8;
	const forward = tabContentTransitionFrame(85, 170, 'snappy', off, 1);
	assert.ok(forward.outgoingX < 0 && forward.outgoingX > -off);
	assert.ok(forward.incomingX > 0 && forward.incomingX < off);
	assert.ok(forward.outgoingOpacity > 0 && forward.outgoingOpacity < 1);
	assert.ok(forward.incomingOpacity > 0 && forward.incomingOpacity < 1);
	const backward = tabContentTransitionFrame(85, 170, 'snappy', off, -1);
	assert.equal(backward.outgoingX || 0, -forward.outgoingX || 0);
	assert.equal(backward.incomingX || 0, -forward.incomingX || 0);
	const end = tabContentTransitionFrame(170, 170, 'snappy', off, 1);
	assert.equal(end.done, true);
	assert.equal(end.outgoingX, -off);
	assert.ok(Math.abs(end.incomingX) < 0.001);
	assert.equal(end.outgoingOpacity, 0);
	assert.equal(end.incomingOpacity, 1);
	assert.ok(Math.abs(tabContentTransitionFrame(0, 170, 'snappy', off, 1).outgoingX) < 0.001);
	assert.equal(tabSlideFrame(85, 170, 'snappy', off, 1).incomingOpacity, forward.incomingOpacity);
	assert.equal(TAB_CONTENT_CROSSFADE_OFFSET_PX, 8);
});

test('retire frame fades and scales to 0.96, recurve clamps', () => {
	const mid = retireFrame(75, RETIRE_DURATION_MS);
	assert.equal(mid.scale, 1 + (RETIRE_SCALE - 1) * mid.eased);
	assert.equal(mid.opacity, 1 - mid.eased);
	const end = retireFrame(RETIRE_DURATION_MS, RETIRE_DURATION_MS);
	assert.equal(end.done, true);
	assert.equal(end.scale, RETIRE_SCALE);
	assert.equal(recurveProgress(-1, 'snappy'), 0);
	assert.equal(recurveProgress(2, 'snappy'), 1);
});

test('tab slide track runs one clock-driven slide and cleans up at duration', () => {
	const clock = makeClock();
	const calls = { changes: [], publishes: [] };
	const track = makeTrack(clock, calls);
	assert.equal(
		track.start({ paneId: 'p1', fromViewId: 'a', toViewId: 'b', offsetPx: 8, dir: 1, durationMs: 170, curveName: 'snappy' }),
		true
	);
	assert.equal(track.slides.size, 1);
	assert.equal(track.slides.get('p1').outgoingPx, 0);
	assert.equal(track.slides.get('p1').incomingOpacity, 0);
	assert.equal(clock.frames, 1);
	assert.equal(clock.timers, 1);

	clock.stepFrame(85);
	const mid = track.slides.get('p1');
	assert.ok(mid.outgoingPx < 0 && mid.outgoingPx > -8);
	assert.ok(mid.incomingPx > 0 && mid.incomingPx < 8);
	assert.ok(mid.incomingOpacity > 0 && mid.incomingOpacity < 1);
	assert.equal(clock.frames, 1, 'keeps requesting frames while animating');
	const emittedMid = calls.changes.at(-1).get('p1').outgoingPx;
	assert.equal(emittedMid, mid.outgoingPx);
	assert.equal(calls.publishes.at(-1).get('p1').outgoingPx, mid.outgoingPx);

	clock.stepFrame(170);
	assert.equal(track.slides.size, 0);
	assert.equal(clock.frames, 0);
	assert.equal(clock.timers, 0, 'done frame clears the cleanup timer');
	assert.equal(calls.changes.at(-1).size, 0);
	assert.equal(calls.publishes.at(-1).size, 0);
});

test('tab slide track snaps instead of animating for instant motion', () => {
	const clock = makeClock();
	const track = makeTrack(clock);
	assert.equal(
		track.start({ paneId: 'p1', fromViewId: 'a', toViewId: 'b', offsetPx: 8, durationMs: 0, snap: true }),
		false
	);
	assert.equal(
		track.start({ paneId: 'p1', fromViewId: 'a', toViewId: 'a', offsetPx: 8, durationMs: 170 }),
		false
	);
	assert.equal(track.slides.size, 0);
	assert.equal(clock.frames, 0);
	assert.equal(clock.timers, 0);
});

test('tab slide track fades even when offset is zero', () => {
	const clock = makeClock();
	const track = makeTrack(clock);
	assert.equal(
		track.start({ paneId: 'p1', fromViewId: 'a', toViewId: 'b', offsetPx: 0, durationMs: 170 }),
		true
	);
	clock.stepFrame(85);
	const mid = track.slides.get('p1');
	assert.ok(Math.abs(mid.outgoingPx) < 0.001);
	assert.ok(Math.abs(mid.incomingPx) < 0.001);
	assert.ok(mid.outgoingOpacity < 1);
	assert.ok(mid.incomingOpacity > 0);
});

test('tab slide track interruption replaces the slide and old timer cannot clear the new one', () => {
	const clock = makeClock();
	const calls = { changes: [], publishes: [] };
	const track = makeTrack(clock, calls);
	track.start({ paneId: 'p1', fromViewId: 'a', toViewId: 'b', offsetPx: 8, durationMs: 170 });
	clock.stepFrame(60);
	assert.equal(calls.changes.length, 2);

	// Second switch interrupts: old slide finishes, new one starts at 0 offset.
	track.start({ paneId: 'p1', fromViewId: 'b', toViewId: 'c', offsetPx: 8, dir: -1, durationMs: 170 });
	assert.equal(track.slides.size, 1);
	assert.equal(track.slides.get('p1').fromViewId, 'b');
	assert.equal(track.slides.get('p1').outgoingPx, 0);
	assert.equal(clock.frames, 1);
	assert.equal(clock.timers, 1, 'only the replacement timer remains');

	clock.stepFrame(60 + 60);
	assert.ok(track.slides.get('p1').outgoingPx > 0, 'reverse slide moves right');

	// The first timer's original deadline passes; it must not remove the new slide.
	clock.runTimers(170 + TAB_SLIDE_CLEANUP_GRACE_MS);
	assert.equal(track.slides.size, 1);
	assert.equal(track.slides.get('p1').fromViewId, 'b');
	assert.equal(clock.timers, 1, 'new timer stays tracked');

	clock.stepFrame(60 + 170);
	assert.equal(track.slides.size, 0);
	assert.equal(clock.timers, 0);
});

test('tab slide track cleanup timer removes a slide when frames stop', () => {
	const clock = makeClock();
	const calls = { changes: [], publishes: [] };
	const track = makeTrack(clock, calls);
	track.start({ paneId: 'p1', fromViewId: 'a', toViewId: 'b', offsetPx: 8, durationMs: 170 });
	clock.runTimers(170 + TAB_SLIDE_CLEANUP_GRACE_MS);
	assert.equal(track.slides.size, 0);
	assert.equal(clock.timers, 0);
	assert.equal(calls.changes.at(-1).size, 0);
	assert.equal(calls.publishes.at(-1).size, 0);
});

test('tab slide track tracks panes independently and stop tears everything down', () => {
	const clock = makeClock();
	const calls = { changes: [], publishes: [] };
	const track = makeTrack(clock, calls);
	track.start({ paneId: 'p1', fromViewId: 'a', toViewId: 'b', offsetPx: 8, durationMs: 170 });
	track.start({ paneId: 'p2', fromViewId: 'c', toViewId: 'd', offsetPx: 8, durationMs: 170 });
	assert.equal(track.slides.size, 2);
	assert.equal(clock.frames, 1, 'one shared RAF loop');
	assert.equal(clock.timers, 2);

	track.clear('p1');
	assert.equal(track.slides.size, 1);
	assert.equal(track.slides.has('p2'), true);
	assert.equal(clock.timers, 1);
	track.clear('missing');
	assert.equal(track.slides.size, 1);

	track.stop();
	assert.equal(track.slides.size, 0);
	assert.equal(clock.frames, 0);
	assert.equal(clock.timers, 0);
	assert.equal(calls.publishes.at(-1).size, 0);

	// stop with no active slides still publishes the cleared snapshot to parents.
	calls.publishes.length = 0;
	track.stop();
	assert.equal(calls.publishes.length, 1);
	assert.equal(calls.publishes[0].size, 0);
});
