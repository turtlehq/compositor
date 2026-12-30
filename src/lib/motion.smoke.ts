// ADR-0006 & ADR-0010 smoke: `bun src/lib/motion.smoke.ts`
import assert from 'node:assert/strict';
import {
	computeClippedReflowBox,
	computePaneEntryFromRect,
	computeReflowTransform,
	computeShakeOffset,
	computeTabFlipDeltas,
	createSpringRectState,
	easeLayout,
	easeOutExpo,
	easeTab,
	evaluateSpring,
	GHOST_CLEANUP_GRACE_MS,
	GHOST_LERP_SPEED,
	inferPaneEntrySide,
	LAYOUT_DURATION_MS,
	layoutPaneRectsChanged,
	lerpRect,
	programmaticScrollBehavior,
	reflowTransformStyle,
	resolveAnimationLeaf,
	resolveEffectiveMotion,
	RETIRE_DURATION_MS,
	SHAKE_DURATION_MS,
	shouldAnimateLayout,
	shouldAnimateTab,
	SPRING_LAYOUT,
	SPRING_RUBBER,
	SPRING_TAB,
	springDampingRatio,
	springFromResponse,
	stepSpringRect,
	TAB_DURATION_MS,
	TAB_EXIT_DURATION_MS,
	TAB_FLIP_THRESHOLD_PX
} from './motion.ts';

assert.equal(resolveEffectiveMotion('none'), 'none');
assert.equal(resolveEffectiveMotion('reduced'), 'reduced');
assert.equal(programmaticScrollBehavior('full'), 'smooth');
assert.equal(programmaticScrollBehavior('reduced'), 'instant');

// Duration constants match Turtle brand scale.css & mock parity (TRL-20)
assert.equal(LAYOUT_DURATION_MS, 280);
assert.equal(TAB_DURATION_MS, 170);
assert.equal(RETIRE_DURATION_MS, 150);
assert.equal(TAB_EXIT_DURATION_MS, 136);
assert.equal(TAB_FLIP_THRESHOLD_PX, 1);
assert.equal(GHOST_CLEANUP_GRACE_MS, 80);
assert.equal(SHAKE_DURATION_MS, 340);
assert.equal(GHOST_LERP_SPEED, 24);

// Easing curves: endpoints + monotonic rise
assert.equal(easeOutExpo(0), 0);
assert.equal(easeOutExpo(1), 1);
assert.ok(easeOutExpo(0.5) > 0.9, `expected easeOutExpo(0.5) > 0.9, got ${easeOutExpo(0.5)}`);
assert.ok(easeOutExpo(0.2) < easeOutExpo(0.5));

assert.equal(easeLayout(0), 0);
assert.equal(easeLayout(1), 1);
assert.ok(easeLayout(0.5) > 0.8 && easeLayout(0.5) < 1);

assert.equal(easeTab(0), 0);
assert.equal(easeTab(1), 1);
assert.ok(easeTab(0.5) > 0.8 && easeTab(0.5) < 1);

// Pointer vs keyboard gating
assert.equal(shouldAnimateLayout('full', 'pointer'), true);
assert.equal(shouldAnimateLayout('full', 'keyboard'), false);
assert.equal(shouldAnimateLayout('reduced', 'pointer'), false);
assert.equal(shouldAnimateLayout('none', 'pointer'), false);
assert.equal(shouldAnimateTab('full'), true);
assert.equal(shouldAnimateTab('reduced'), false);
assert.equal(shouldAnimateTab('none'), false);

// Translate + clip reflow helper
const from = { x: 100, y: 20, w: 300, h: 400 };
const to = { x: 0, y: 20, w: 500, h: 300 };

const at0 = computeReflowTransform(from, to, 0);
assert.deepEqual(at0, { tx: 100, ty: 0, clipRight: 200, clipBottom: 0, active: true });
assert.ok(reflowTransformStyle(at0).includes('translate3d(100.00px, 0.00px, 0)'));
assert.ok(reflowTransformStyle(at0).includes('clip-path: inset(0px 200.00px 0.00px 0px)'));

const atHalf = computeReflowTransform(from, to, 0.5);
assert.deepEqual(atHalf, { tx: 50, ty: 0, clipRight: 100, clipBottom: 0, active: true });

const at1 = computeReflowTransform(from, to, 1);
assert.deepEqual(at1, { tx: 0, ty: 0, clipRight: 0, clipBottom: 0, active: false });
assert.equal(reflowTransformStyle(at1), '');

// Outer clipping box equivalent for renderers without CSS clip-path (Qt)
assert.deepEqual(computeClippedReflowBox(from, to, 0), {
	x: 100,
	y: 20,
	w: 300,
	h: 300,
	active: true
});
assert.deepEqual(computeClippedReflowBox(from, to, 0.5), {
	x: 50,
	y: 20,
	w: 400,
	h: 300,
	active: true
});
assert.deepEqual(computeClippedReflowBox(from, to, 1), {
	x: 0,
	y: 20,
	w: 500,
	h: 300,
	active: false
});

// Frame-rate-independent drop ghost lerp
const gMid = lerpRect({ x: 0, y: 0, w: 100, h: 100 }, { x: 100, y: 0, w: 200, h: 100 }, 0.016);
assert.equal(gMid.settled, false);
assert.ok(gMid.rect.x > 25 && gMid.rect.x < 40, `expected smooth step, got ${gMid.rect.x}`);
assert.ok(gMid.rect.w > 125 && gMid.rect.w < 140, `expected smooth width, got ${gMid.rect.w}`);
const gSnap = lerpRect(
	{ x: 99.8, y: 0.1, w: 200.2, h: 100 },
	{ x: 100, y: 0, w: 200, h: 100 },
	0.016
);
assert.equal(gSnap.settled, true);
assert.deepEqual(gSnap.rect, { x: 100, y: 0, w: 200, h: 100 });
// dt clamp check (0s clamps to 0.001s, huge dt clamps to 0.05s)
const gZeroDt = lerpRect({ x: 0, y: 0, w: 100, h: 100 }, { x: 100, y: 0, w: 100, h: 100 }, 0);
assert.ok(gZeroDt.rect.x > 0 && gZeroDt.rect.x < 5);
const gBigDt = lerpRect({ x: 0, y: 0, w: 100, h: 100 }, { x: 100, y: 0, w: 100, h: 100 }, 10);
assert.ok(gBigDt.rect.x < 90, `expected dt clamped to 0.05s, got ${gBigDt.rect.x}`);

// Damped shake offset for blocked min-size splits
assert.equal(computeShakeOffset(0), 0);
assert.equal(computeShakeOffset(-0.2), 0);
assert.equal(computeShakeOffset(1), 0);
assert.equal(computeShakeOffset(1.4), 0);
assert.ok(computeShakeOffset(0.1) > 4, `expected initial peak > 4, got ${computeShakeOffset(0.1)}`);
assert.ok(
	computeShakeOffset(0.3) < 0,
	`expected opposite swing < 0, got ${computeShakeOffset(0.3)}`
);
assert.ok(Math.abs(computeShakeOffset(0.9)) < Math.abs(computeShakeOffset(0.1)));

// Sibling tab FLIP deltas (TRL-20)
const prevLefts = new Map([
	['a', 10],
	['b', 110],
	['c', 210],
	['removed', 310]
]);
const nextLefts = new Map([
	['a', 10.4], // sub-pixel delta (< 1px) → skipped
	['b', 60], // shifted left by 50px → dx = +50
	['c', 260], // shifted right by 50px → dx = -50
	['new', 360] // newly added → skipped
]);
const flipDeltas = computeTabFlipDeltas(prevLefts, nextLefts);
assert.equal(flipDeltas.size, 2);
assert.equal(flipDeltas.get('b'), 50);
assert.equal(flipDeltas.get('c'), -50);
assert.equal(flipDeltas.has('a'), false);
assert.equal(flipDeltas.has('new'), false);
assert.equal(flipDeltas.has('removed'), false);

// Custom threshold respects exact boundary
const tightDeltas = computeTabFlipDeltas(prevLefts, nextLefts, 0.25);
assert.equal(tightDeltas.has('a'), true);

// Analytical spring solver: critical, underdamped, overdamped + mid-flight velocity continuity
assert.ok(Math.abs(springDampingRatio(SPRING_LAYOUT) - 1) < 1e-6);
assert.ok(Math.abs(springDampingRatio(SPRING_TAB) - 1) < 1e-6);
assert.ok(Math.abs(springDampingRatio(SPRING_RUBBER) - 0.78) < 1e-6);
const overSpring = springFromResponse(0.3, 1.4);
assert.ok(springDampingRatio(overSpring) > 1.39);

// Critical spring reaches target monotonically with zero overshoot
assert.equal(evaluateSpring(0, SPRING_LAYOUT).position, 0);
for (let ms = 20; ms <= 600; ms += 20) {
	const s = evaluateSpring(ms / 1000, SPRING_LAYOUT);
	assert.ok(s.position >= 0 && s.position <= 1.0001, `critical spring overshot: ${s.position}`);
}
assert.ok(evaluateSpring(0.4, SPRING_LAYOUT).position > 0.98);

// Underdamped spring overshoots > 1 before settling
let sawOvershoot = false;
for (let ms = 20; ms <= 600; ms += 20) {
	if (evaluateSpring(ms / 1000, SPRING_RUBBER).position > 1.005) sawOvershoot = true;
}
assert.equal(sawOvershoot, true, 'underdamped spring should overshoot');

// Overdamped spring approaches 1 without overshoot
for (let ms = 20; ms <= 600; ms += 20) {
	const s = evaluateSpring(ms / 1000, overSpring);
	assert.ok(s.position <= 1.0001);
}

// Mid-flight retargeting preserves position & velocity without jumping
let sr = createSpringRectState({ x: 0, y: 0, w: 400, h: 300 });
for (let i = 0; i < 6; i++) {
	sr = stepSpringRect(sr, { x: 200, y: 0, w: 400, h: 300 }, 0.016, SPRING_LAYOUT).state;
}
const midX = sr.x;
const midVx = sr.vx;
assert.ok(midX > 40 && midX < 180);
assert.ok(midVx > 100, `expected positive mid-flight velocity, got ${midVx}`);
// Retarget halfway to x = 350: first frame continues forward smoothly from midX
const retargeted = stepSpringRect(sr, { x: 350, y: 0, w: 300, h: 300 }, 0.016, SPRING_LAYOUT);
assert.ok(retargeted.rect.x > midX && retargeted.rect.x < midX + 60);
// Eventually settles on new target
let curSr = retargeted.state;
let done = false;
for (let i = 0; i < 60; i++) {
	const step = stepSpringRect(curSr, { x: 350, y: 0, w: 300, h: 300 }, 0.016, SPRING_LAYOUT);
	curSr = step.state;
	if (step.settled) {
		done = true;
		assert.deepEqual(step.rect, { x: 350, y: 0, w: 300, h: 300 });
		break;
	}
}
assert.equal(done, true, 'spring rect settled within 1s');

// Inheriting AnimationTree resolution + overrides + reduced/keyboard rules
const inFull = resolveAnimationLeaf('panesIn', 'full', 'pointer');
assert.equal(inFull.enabled, true);
assert.equal(inFull.curve, 'springLayout'); // inherited from `panes`
assert.equal(inFull.durationMs, 280); // inherited from `panes`
assert.equal(inFull.style, 'slidefade'); // overridden on `panesIn`
assert.equal(inFull.minRatio, 0.16);

// Keyboard cause disables pointerOnly `panesIn`, keeps `fadeSwitch`
assert.equal(resolveAnimationLeaf('panesIn', 'full', 'keyboard').enabled, false);
assert.equal(resolveAnimationLeaf('fadeSwitch', 'full', 'keyboard').enabled, true);

// Tabs are local motion: keyboard cause still animates, with Snappy curve and 170/136ms tokens
const tabsFull = resolveAnimationLeaf('tabsIn', 'full', 'keyboard');
assert.equal(tabsFull.enabled, true);
assert.equal(tabsFull.curve, 'tab');
assert.equal(tabsFull.durationMs, 170);
assert.equal(tabsFull.style, 'popin');
assert.equal(tabsFull.minRatio, 0.88);
const tabsOutFull = resolveAnimationLeaf('tabsOut', 'full', 'pointer');
assert.equal(tabsOutFull.durationMs, 136);
assert.equal(tabsOutFull.minRatio, 0.86);
assert.equal(resolveAnimationLeaf('tabsMove', 'full', 'pointer').curve, 'tab');

// Reduced motion disables spatial `panesMove` / `panesIn`, keeps quick `fade` on `overlaysIn`
assert.equal(resolveAnimationLeaf('panesIn', 'reduced', 'pointer').enabled, false);
assert.equal(resolveAnimationLeaf('panesMove', 'reduced', 'pointer').enabled, false);
const ovReduced = resolveAnimationLeaf('overlaysIn', 'reduced', 'pointer');
assert.equal(ovReduced.enabled, true);
assert.equal(ovReduced.style, 'fade');
assert.equal(ovReduced.durationMs, 80);

// Disabling parent `panes` branch disables all children (`panesIn`, `panesMove`, `panesOut`)
assert.equal(
	resolveAnimationLeaf('panesIn', 'full', 'pointer', { panes: { enabled: false } }).enabled,
	false
);
assert.equal(
	resolveAnimationLeaf('panesOut', 'full', 'pointer', { panes: { enabled: false } }).enabled,
	false
);

// `panesIn` split-seam entrance inference & starting rect
const priorMap = new Map([['donor', { x: 6, y: 6, w: 1000, h: 600 }]]);
const rightChild = { x: 512, y: 6, w: 494, h: 600 };
const leftChild = { x: 6, y: 6, w: 494, h: 600 };
const bottomChild = { x: 6, y: 312, w: 1000, h: 294 };
const topChild = { x: 6, y: 6, w: 1000, h: 294 };
assert.equal(inferPaneEntrySide(rightChild, priorMap), 'right');
assert.equal(inferPaneEntrySide(leftChild, priorMap), 'left');
assert.equal(inferPaneEntrySide(bottomChild, priorMap), 'bottom');
assert.equal(inferPaneEntrySide(topChild, priorMap), 'top');

const entryRight = computePaneEntryFromRect(rightChild, 'right', 0.2);
assert.ok(Math.abs(entryRight.x + entryRight.w - (rightChild.x + rightChild.w)) < 1e-6);
assert.ok(Math.abs(entryRight.w - rightChild.w * 0.2) < 1e-6);
const entryLeft = computePaneEntryFromRect(leftChild, 'left', 0.2);
assert.equal(entryLeft.x, leftChild.x);
assert.ok(Math.abs(entryLeft.w - leftChild.w * 0.2) < 1e-6);

const samePanes = new Map([['a', { x: 0, y: 0, w: 100, h: 80 }]]);
assert.equal(layoutPaneRectsChanged(samePanes, samePanes), false);
assert.equal(
	layoutPaneRectsChanged(samePanes, new Map([['a', { x: 0.2, y: 0, w: 100, h: 80 }]])),
	false
);
assert.equal(
	layoutPaneRectsChanged(samePanes, new Map([['a', { x: 12, y: 0, w: 88, h: 80 }]])),
	true
);
assert.equal(
	layoutPaneRectsChanged(
		samePanes,
		new Map([
			['a', { x: 0, y: 0, w: 48, h: 80 }],
			['b', { x: 52, y: 0, w: 48, h: 80 }]
		])
	),
	true
);

console.log('motion smoke: ok');
