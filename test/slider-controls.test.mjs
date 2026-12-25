import test from 'node:test';
import assert from 'node:assert/strict';

function makeSignal() {
	const listeners = new Set();
	return {
		connect(fn) {
			listeners.add(fn);
		},
		disconnect(fn) {
			listeners.delete(fn);
		},
		emit(...args) {
			for (const fn of listeners) fn(...args);
		}
	};
}

function createMockItem(type = 'Rectangle', overrides = {}) {
	const base = {
		_type: type,
		x: 0,
		y: 0,
		width: 160,
		height: 20,
		opacity: 1,
		scale: 1,
		rotation: 0,
		color: 'transparent',
		radius: 0,
		border: { width: 0, color: '#000000' },
		activeFocus: false,
		activeFocusChanged: makeSignal(),
		destroy() {}
	};
	return Object.assign(base, overrides);
}

globalThis.Qt = {
	matrix4x4: (...v) => v,
	createQmlObject(qml) {
		if (qml.includes('HoverHandler')) {
			return { hovered: false, hoveredChanged: makeSignal() };
		}
		if (qml.includes('TapHandler')) {
			return { pressed: false, pressedChanged: makeSignal() };
		}
		if (qml.includes('PauseAnimation')) {
			const inner = { target: null, property: '', duration: 0, to: null, easing: { type: 6 } };
			return {
				pause: { duration: 0 },
				anim: inner,
				restart() {
					if (inner.target && inner.property) inner.target[inner.property] = inner.to;
				},
				stop() {}
			};
		}
		return { destroy() {} };
	}
};

const { applyClasses } = await import('../src/tw.js');

function clampStep(v, min, max, step) {
	const clamped = Math.max(min, Math.min(max, v));
	const snapped = Math.round((clamped - min) / step) * step + min;
	return Math.max(min, Math.min(max, snapped));
}

/** Same math as `Slider.svelte` `updateFromClientX`. */
function valueFromClientX(clientX, rect, { min = 0, max = 100, step = 1 } = {}) {
	if (rect.width <= 0) return null;
	const ratio = Math.max(0, Math.min(1, (clientX - rect.x) / rect.width));
	return clampStep(min + ratio * (max - min), min, max, step);
}

test('slider: getRect stage coords map clientX to value', () => {
	const rect = { x: 100, y: 40, width: 200, height: 20 };
	assert.equal(valueFromClientX(100, rect), 0);
	assert.equal(valueFromClientX(300, rect), 100);
	assert.equal(valueFromClientX(200, rect), 50);
	assert.equal(valueFromClientX(50, rect), 0);
	assert.equal(valueFromClientX(400, rect), 100);
	assert.equal(valueFromClientX(200, { ...rect, width: 0 }), null);
});

function makeNode(name) {
	const item = createMockItem('Rectangle');
	return {
		name,
		item,
		attributes: {},
		children: [],
		layout: {},
		scheduleLayout() {}
	};
}

const assign = (element, key, val) => {
	const path = key.split('.');
	let t = element.item;
	for (const p of path.slice(0, -1)) t = t[p];
	t[path[path.length - 1]] = val;
};

test('tw: transition-colors animates on second apply after twMounted', () => {
	const el = makeNode('box');
	el.attributes.class = 'transition-colors duration-150 bg-zinc-900';
	applyClasses(el, assign);
	assert.equal(el.item.color, '#18181b');
	assert.equal(el.twAnims?.get('color'), undefined);

	el.attributes.class = 'transition-colors duration-150 bg-violet-500/20';
	applyClasses(el, assign);
	assert.ok(el.twAnims?.get('color'), 'color transition starts after mount');
	assert.equal(el.twAnims.get('color').anim.duration, 150);
});

test('tw: hover:scale-105 applies item.scale when hovered', () => {
	const el = makeNode('box');
	el.attributes.class = 'hover:scale-105';
	applyClasses(el, assign);
	assert.equal(el.item.scale, 1);
	assert.ok(el.twHover, 'hover handler installed');

	el.twHover.hovered = true;
	el.twHover.hoveredChanged.emit();
	assert.equal(el.item.scale, 1.05);
});