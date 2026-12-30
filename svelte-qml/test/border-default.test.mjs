import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// A border color alone must not draw a border: Qt's default width is 1, CSS's is 0.

const signal = { connect() {}, disconnect() {} };

function makeItem(type, parent) {
	return {
		type, parent, x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
		opacity: 1, scale: 1, rotation: 0, visible: true, enabled: true, clip: false,
		color: '#ffffff', radius: 0, border: { width: 1, color: '#000000' },
		transform: [], anchors: {}, layer: { enabled: false, effect: null },
		widthChanged: signal, heightChanged: signal, destroy() {}
	};
}

globalThis.Qt = {
	createComponent: (_module, type) => ({ status: 1, createObject: (parent) => makeItem(type, parent) }),
	createQmlObject: (qml) => {
		return { qml, restart() {}, stop() {}, destroy() {} };
	}
};

const { outputFiles } = await build({
	stdin: {
		contents: `
			export { default as renderer } from './src/renderer.js';
			export { setHolder } from './src/qt.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setHolder } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);
setHolder(makeItem('Item', null));

function element(name, cls) {
	const el = renderer.createElement(name);
	if (cls) renderer.setAttribute(el, 'class', cls);
	return el;
}

test('border: border-l-4 with a color does not outline the other sides', () => {
	const el = element('box', 'border-l-4 border-emerald-400');
	assert.equal(el.item.border.width, 0);
	assert.equal(el.item.border.color, '#34d399');
});

test('border: `border` draws 1px, and removing it goes back to none', () => {
	const el = element('box', 'border border-zinc-800');
	assert.equal(el.item.border.width, 1);
	renderer.setAttribute(el, 'class', 'border-zinc-800');
	assert.equal(el.item.border.width, 0);
});
