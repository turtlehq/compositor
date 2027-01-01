import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { mergeProps } from '../src/bits/merge-props.js';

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

const a11yCalls = [];

function installSpreadQtMock() {
	globalThis.Qt = {
		matrix4x4: (...v) => v,
		createComponent: () => ({
			status: 1,
			createObject: (parent) => ({
				parent,
				x: 0,
				y: 0,
				width: 0,
				height: 0,
				implicitWidth: 0,
				implicitHeight: 0,
				opacity: 1,
				scale: 1,
				rotation: 0,
				visible: true,
				enabled: true,
				clip: false,
				color: 'transparent',
				radius: 0,
				border: { width: 0, color: '#000000' },
				transform: [],
				anchors: {},
				layer: { enabled: false, effect: null },
				widthChanged: makeSignal(),
				heightChanged: makeSignal(),
				destroy() {}
			})
		}),
		createQmlObject(qml) {
			if (qml.includes('Accessible.role')) {
				return {
					setRole(t, v) {
						a11yCalls.push(['role', t, v]);
					},
					setName(t, v) {
						a11yCalls.push(['name', t, v]);
					},
					setDesc(t, v) {
						a11yCalls.push(['desc', t, v]);
					},
					attachKeys() {}
				};
			}
			return {
				dpr: 1,
				dprChanged: makeSignal(),
				running: false,
				restart() {
					this.running = true;
				},
				stop() {
					this.running = false;
				},
				destroy() {}
			};
		}
	};
}

installSpreadQtMock();

const { outputFiles } = await build({
	stdin: {
		contents: `
			export { default as renderer } from './src/renderer.js';
			export { setHolder } from './src/qt.js';
			export { clearEventState, dispatchEvent } from './src/events.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setHolder, clearEventState } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);

setHolder({ _parking: true });

test('mergeProps: chains onclick handlers', () => {
	const order = [];
	const props = mergeProps(
		{ onclick: () => order.push('a') },
		{ onclick: () => order.push('b') }
	);
	props.onclick();
	assert.deepEqual(order, ['a', 'b']);
});

/** Apply a spread props object the way Svelte's custom renderer does. */
function applySpread(element, props) {
	for (const [key, value] of Object.entries(props)) {
		if (key.startsWith('on') && typeof value === 'function') {
			const type = key.length > 2 ? key.slice(2) : key;
			renderer.addEventListener(element, type, value);
		} else if (value != null && value !== false) {
			renderer.setAttribute(element, key, value);
		}
	}
}

test('spread parity (QML renderer): role, aria-*, data-*, tabindex, class', () => {
	installSpreadQtMock();
	clearEventState();

	const el = renderer.createElement('button');
	applySpread(el, {
		role: 'menuitem',
		'aria-label': 'Duplicate',
		'data-highlighted': '',
		'data-state': 'open',
		tabindex: 0,
		class: 'px-2 py-1 text-zinc-200'
	});

	assert.equal(renderer.getAttribute(el, 'role'), 'menuitem');
	assert.equal(renderer.getAttribute(el, 'aria-label'), 'Duplicate');
	assert.equal(renderer.getAttribute(el, 'data-highlighted'), '');
	assert.equal(renderer.getAttribute(el, 'data-state'), 'open');
	assert.equal(String(renderer.getAttribute(el, 'tabindex')), '0');
	assert.equal(renderer.getAttribute(el, 'class'), 'px-2 py-1 text-zinc-200');
});

test('spread parity (QML renderer): type on button is stored but not assigned to QML item', () => {
	installSpreadQtMock();
	clearEventState();

	const el = renderer.createElement('button');
	assert.doesNotThrow(() => {
		applySpread(el, { type: 'button', class: 'px-2' });
	});
	assert.equal(renderer.getAttribute(el, 'type'), 'button');
});
