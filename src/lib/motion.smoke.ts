// ADR-0006 & ADR-0010 smoke: `bun src/lib/motion.smoke.ts`
import assert from 'node:assert/strict';
import {
	computeReflowTransform,
	easeLayout,
	easeOutExpo,
	easeTab,
	LAYOUT_DURATION_MS,
	programmaticScrollBehavior,
	reflowTransformStyle,
	resolveEffectiveMotion,
	shouldAnimateLayout,
	shouldAnimateTab,
	TAB_DURATION_MS
} from './motion.ts';

assert.equal(resolveEffectiveMotion('none'), 'none');
assert.equal(resolveEffectiveMotion('reduced'), 'reduced');
assert.equal(programmaticScrollBehavior('full'), 'smooth');
assert.equal(programmaticScrollBehavior('reduced'), 'instant');

// Duration constants match Turtle brand scale.css
assert.equal(LAYOUT_DURATION_MS, 280);
assert.equal(TAB_DURATION_MS, 170);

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
assert.ok(easeTab(0.5) > 0.75 && easeTab(0.5) < 1);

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

console.log('motion smoke: ok');
