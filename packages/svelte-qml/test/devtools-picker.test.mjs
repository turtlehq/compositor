import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { call, createHub } from '../devtools/hub.mjs';
import { handle, tools } from '../devtools/mcp.mjs';
const project = fileURLToPath(new URL('..', import.meta.url));

function makeItem(parent) {
	const signal = { connect() {}, disconnect() {} };
	return {
		parent, x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0, z: 0,
		opacity: 1, scale: 1, rotation: 0, visible: true, enabled: true, clip: false,
		color: 'transparent', radius: 0, border: { width: 0, color: '#000000' },
		transform: [], anchors: {}, layer: { enabled: false, effect: null }, text: '',
		widthChanged: signal, heightChanged: signal, textChanged: signal,
		mapToItem(target, x = 0, y = 0) {
			let item = this;
			let ax = x;
			let ay = y;
			while (item && item !== target) {
				ax += item.x ?? 0;
				ay += item.y ?? 0;
				item = item.parent;
			}
			return { x: ax, y: ay };
		},
		destroy() {}
	};
}

globalThis.Qt = {
	matrix4x4: (...v) => v,
	createComponent: () => ({ status: 1, createObject: (parent) => makeItem(parent) }),
	createQmlObject: (qml, parent) => Object.assign(makeItem(parent), {
		setName() {},
		width: parent?.width ?? 400,
		height: parent?.height ?? 300
	})
};

const { outputFiles } = await build({
	stdin: {
		contents: `
			import renderer from './src/renderer.js';
			import { track } from './devtools/agent/track.js';
			import './devtools/agent/pick.js';
			export { begin, run, registerCommand, elementAt, selectionJson, boxOf } from './devtools/agent/commands.js';
			export { setPickMode, getPickMode, getSelection, initPick, teardownPick } from './devtools/agent/pick.js';
			export const tracked = track(renderer);
			export { setHolder } from './src/qt.js';`,
		resolveDir: project
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production'],
	define: { DEVTOOLS_URL: '"http://127.0.0.1:9"' }
});
const mod = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);
const { tracked: r, begin, run, setHolder, setPickMode, getPickMode, getSelection, elementAt, selectionJson, initPick, teardownPick } = mod;
setHolder(makeItem(null));

function mount() {
	const stage = Object.assign(makeItem(null), { width: 400, height: 300 });
	const root = r.createFragment();
	root.item = stage;
	const outer = r.createElement('box');
	r.setAttribute(outer, 'class', 'flex w-40');
	const inner = r.createElement('text');
	r.insert(inner, r.createText('Hello'), null);
	r.insert(outer, inner, null);
	r.insert(root, outer, null);
	if (!outer.item) outer.item = makeItem(stage);
	if (!inner.item) inner.item = makeItem(outer.item);
	Object.assign(outer.item, { parent: stage, x: 40, y: 60, width: 120, height: 40, z: 1 });
	Object.assign(inner.item, { parent: outer.item, x: 10, y: 10, width: 80, height: 20, z: 2 });
	outer.__svelte_meta = { loc: { file: '/proj/Outer.svelte', line: 2, column: 0 }, parent: { type: 'component', componentTag: 'App', loc: { file: '/proj/App.svelte', line: 10, column: 4 } } };
	inner.__svelte_meta = { loc: { file: '/proj/Inner.svelte', line: 5, column: 2 }, parent: { type: 'component', componentTag: 'Outer', loc: { file: '/proj/Outer.svelte', line: 8, column: 2 } } };
	begin(stage, 1);
	return { stage, outer, inner };
}

test('devtools picker: elementAt prefers smaller nested target', () => {
	const { inner, outer } = mount();
	const hit = elementAt(90, 80);
	assert.equal(hit, inner, 'point on inner should not return outer box only');
	Object.assign(outer.item, { z: 10 });
	const onTop = elementAt(90, 80);
	assert.equal(onTop, outer);
});

test('devtools picker: pickMode toggles without throwing', () => {
	mount();
	const overlay = Object.assign(makeItem(null), { width: 400, height: 300 });
	const saved = globalThis.Qt.createQmlObject;
	globalThis.Qt.createQmlObject = (qml, parent) => {
		if (qml.includes('Shortcut')) {
			assert.match(qml, /property var pick/);
			return { destroy() {}, pick: null };
		}
		if (qml.includes('pick-input') || qml.includes('id: input')) {
			assert.match(qml, /property var pick/);
			const item = makeItem(parent);
			item.pick = { onHover() {}, onPickClick() {}, onOverlayKey: () => false };
			return item;
		}
		if (qml.includes('pick-bridge') || qml.includes('id: bridge')) return Object.assign(makeItem(parent), { hub: { hubOpen() {} } });
		if (qml.includes('pick-card') || qml.includes('id: card')) {
			assert.doesNotMatch(qml, /\boverlay\./);
			assert.match(qml, /property var bridge/);
			return {
				visible: false,
				destroy() {},
				set tagLine(_v) {},
				set classLine(_v) {},
				set writtenText(_v) {},
				set usedText(_v) {},
				set bridge(_v) {}
			};
		}
		if (qml.includes('pick-frame')) return Object.assign(makeItem(parent), { follow() {}, set target(_v) {}, set label(_v) {} });
		return saved(qml, parent);
	};
	const shell = { _t: 'svelte-qml devtools' };
	Object.defineProperty(shell, 'title', {
		get() { return shell._t; },
		set(v) { shell._t = v; }
	});
	initPick(overlay, shell);
	assert.equal(getPickMode(), false);
	assert.equal(overlay.enabled, false, 'idle overlay must not eat app clicks');
	assert.equal(overlay.visible, false);
	assert.deepEqual(setPickMode(true), { picking: true });
	assert.equal(getPickMode(), true);
	assert.equal(overlay.enabled, true);
	assert.doesNotThrow(() => run('pickMode', { enabled: false }));
	assert.equal(getSelection(), null);
	assert.equal(overlay.enabled, false);
	globalThis.Qt.createQmlObject = saved;
	teardownPick();
});

test('devtools picker: QML snippets declare the JS properties they assign', () => {
	const src = readFileSync(new URL('../devtools/agent/pick.js', import.meta.url), 'utf8');
	const shell = readFileSync(new URL('../devtools/main.qml', import.meta.url), 'utf8');
	assert.match(src, /Shortcut \{[\s\S]*property var pick/);
	assert.doesNotMatch(src, /overlay\.width/);
	assert.match(shell, /id: pickOverlay; anchors.fill: parent; z: 10000001; enabled: false; visible: false/);
});

test('devtools picker: selectionJson shape', () => {
	const { inner } = mount();
	const json = selectionJson(inner);
	assert.match(json.id, /^\d+\.\d+$/);
	assert.equal(json.tag, 'text');
	assert.equal(json.source.file, '/proj/Inner.svelte');
	assert.equal(json.usedAt.length, 1);
	assert.ok(json.box.width > 0);
});

test('devtools picker: hub stores selection and selected answers', async () => {
	const hub = createHub({ projectRoot: project });
	const port = await hub.listen(0);
	try {
		const payload = {
			id: '1.2',
			tag: 'button',
			text: 'Go',
			source: { file: `${project}/examples/App.svelte`, line: 3, column: 1 },
			usedAt: [{ component: 'Button', file: `${project}/examples/App.svelte`, line: 30, column: 5 }],
			box: { x: 1, y: 2, width: 3, height: 4 },
			selectedAt: '2026-12-25T00:00:00.000Z'
		};
		await fetch(`http://127.0.0.1:${port}/selection`, {
			method: 'POST',
			body: JSON.stringify({ selection: payload })
		});
		const body = await call('selected', {}, port);
		assert.deepEqual(body.value, payload);
		const listed = tools.find((t) => t.name === 'selected');
		assert.ok(listed?.annotations?.readOnlyHint);
		const mcp = await handle({ method: 'tools/call', params: { name: 'selected' } }, async (m, _a) => call(m, {}, port));
		assert.match(mcp.content[0].text, /"tag": "button"/);
	} finally {
		hub.close();
	}
});

test('devtools picker: open refuses paths outside project', async () => {
	const hub = createHub({ projectRoot: project });
	const port = await hub.listen(0);
	try {
		await fetch(`http://127.0.0.1:${port}/selection`, {
			method: 'POST',
			body: JSON.stringify({
				selection: {
					id: '1.1',
					tag: 'box',
					source: { file: '/etc/passwd', line: 1, column: 1 },
					usedAt: [],
					selectedAt: '2026-12-25T00:00:00.000Z'
				}
			})
		});
		const res = await fetch(`http://127.0.0.1:${port}/open`, { method: 'POST', body: JSON.stringify({ which: 'source' }) });
		assert.equal(res.status, 422);
	} finally {
		hub.close();
	}
});
