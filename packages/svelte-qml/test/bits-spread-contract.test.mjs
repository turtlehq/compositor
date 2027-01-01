import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { TRIGGER_SPREAD_BUILDERS } from '../src/bits/spread-contract.js';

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
				objectName: '',
				destroy() {}
			})
		}),
		createQmlObject(qml) {
			if (qml.includes('Accessible.role')) {
				return {
					setRole() {},
					setName() {},
					setDesc() {},
					attachKeys() {}
				};
			}
			if (qml.includes('HoverHandler')) {
				return {
					hovered: false,
					hoveredChanged: makeSignal(),
					destroy() {}
				};
			}
			if (qml.includes('MouseArea')) {
				return {
					anchors: {},
					cursorShape: 0,
					hoverEnabled: false,
					acceptedButtons: 1,
					clicked: makeSignal(),
					doubleClicked: makeSignal(),
					pressedChanged: makeSignal(),
					released: makeSignal(),
					positionChanged: makeSignal(),
					containsMouseChanged: makeSignal(),
					pointerDown: makeSignal(),
					destroy() {}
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
			export { clearEventState } from './src/events.js';`,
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

for (const { id, element: tag, build: buildProps } of TRIGGER_SPREAD_BUILDERS) {
	test(`bits spread contract: ${id} on <${tag}> does not throw on QML renderer`, () => {
		installSpreadQtMock();
		clearEventState();
		const el = renderer.createElement(tag);
		const props = buildProps();
		assert.doesNotThrow(() => applySpread(el, props));
		if (props.type != null) {
			assert.equal(renderer.getAttribute(el, 'type'), props.type);
		}
	});
}