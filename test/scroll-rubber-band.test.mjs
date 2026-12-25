import test from 'node:test';
import assert from 'node:assert/strict';
import {
	applyRubberBandDelta,
	applyFlickableWheelDelta,
	snapFlickableToBounds,
	MAX_OVERSHOOT,
	RUBBER_BAND_RESISTANCE
} from '../src/scroll-physics.js';

test('scroll-physics: in-range delta is unchanged', () => {
	assert.equal(applyRubberBandDelta(50, 0, 100, 10), 60);
	assert.equal(applyRubberBandDelta(50, 0, 100, -10), 40);
});

test('scroll-physics: at min, negative delta overshoots with cap', () => {
	const next = applyRubberBandDelta(0, 0, 100, -20);
	assert.ok(next < 0, 'rubber band past top');
	assert.ok(next >= -MAX_OVERSHOOT);
	assert.equal(next, -20 * RUBBER_BAND_RESISTANCE);
});

test('scroll-physics: at max, positive delta overshoots with cap', () => {
	const next = applyRubberBandDelta(100, 0, 100, 40);
	assert.ok(next > 100);
	assert.ok(next <= 100 + MAX_OVERSHOOT);
});

test('scroll-physics: applyFlickableWheelDelta on mock flickable', () => {
	const fl = {
		contentHeight: 300,
		height: 100,
		contentWidth: 200,
		width: 200,
		contentY: 0,
		contentX: 0
	};
	const moved = applyFlickableWheelDelta(fl, 'y', -30);
	assert.equal(moved, true);
	assert.ok(fl.contentY < 0);
});

test('scroll-physics: wheel overshoot at top then snapFlickableToBounds clamps', () => {
	const flickable = {
		contentHeight: 200,
		height: 100,
		contentWidth: 100,
		width: 100,
		contentY: 0,
		contentX: 0
	};
	applyFlickableWheelDelta(flickable, 'y', -15);
	assert.ok(flickable.contentY < 0, 'wheel at top produces overshoot');

	const Qt = {
		createQmlObject() {
			return {
				target: null,
				property: '',
				to: null,
				from: null,
				restart() {
					if (this.target && this.property != null) this.target[this.property] = this.to;
				}
			};
		}
	};
	snapFlickableToBounds(flickable, 'y', Qt);
	assert.equal(flickable.contentY, 0);
});