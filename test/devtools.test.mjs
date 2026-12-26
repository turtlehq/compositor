import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { call, createHub } from '../devtools/hub.mjs';
import { handle, tools } from '../devtools/mcp.mjs';

function makeItem(parent) {
	const signal = { connect() {}, disconnect() {} };
	const clicked = { handlers: [], connect(fn) { this.handlers.push(fn); }, disconnect() {} };
	return {
		parent, x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
		opacity: 1, scale: 1, rotation: 0, visible: true, enabled: true, clip: false,
		color: 'transparent', radius: 0, border: { width: 0, color: '#000000' },
		transform: [], anchors: {}, layer: { enabled: false, effect: null }, text: '',
		widthChanged: signal, heightChanged: signal, textChanged: signal, pressedChanged: signal,
		clicked, doubleClicked: signal, pointerDown: signal, released: signal, positionChanged: signal,
		mapToItem() { return { x: this.x, y: this.y }; },
		destroy() {}
	};
}

// Called with the point of each mouse click the agent sends.
let onMouse = () => {};

globalThis.Qt = {
	matrix4x4: (...v) => v,
	createComponent: () => ({ status: 1, createObject: (parent) => makeItem(parent) }),
	// Also stands in for the accessibility bridge.
	createQmlObject: (qml, parent) => Object.assign(makeItem(parent), {
		setName() {},
		setRole() {},
		mouseMove() {},
		mouseClick: (_item, x, y) => onMouse(x, y)
	})
};

const { outputFiles } = await build({
	stdin: {
		contents: `
			import renderer from './src/renderer.js';
			import { track } from './devtools/agent/track.js';
			export const tracked = track(renderer);
			export { begin, run } from './devtools/agent/commands.js';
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
const { tracked: r, begin, run, setHolder } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);
setHolder(makeItem(null));

let session = 0;
function mount() {
	const stage = Object.assign(makeItem(null), { width: 400, height: 300 });
	const root = r.createFragment();
	root.item = stage;
	const box = r.createElement('box');
	r.setAttribute(box, 'class', 'flex w-40');
	const label = r.createElement('text');
	const text = r.createText('Hello');
	r.insert(label, text, null);
	r.insert(box, label, null);
	r.insert(root, box, null);
	begin(stage, ++session);
	return { box, label, text };
}
const idOf = (match) => run('tree', { match }).split(' ')[0];
const nextTurn = () => new Promise((done) => setTimeout(done, 0));

test('devtools: tree lists elements with their text, and can be narrowed', () => {
	mount();
	const lines = run('tree').split('\n');
	assert.equal(lines.length, 2);
	assert.match(lines[0], /^\d+\.1 <box>/);
	assert.match(lines[1], /^ {2}\d+\.2 <text> {2}"Hello"/);
	assert.equal(run('tree', { depth: 0 }).split('\n').length, 1);
	assert.match(run('tree', { match: 'w-40' }), /<box>/);
	assert.match(run('tree', { limit: 1 }), /1 more/);
	assert.match(run('tree', { match: 'nope' }), /Nothing matches/);
});

test('devtools: building an element is not an update, changing it later is', async () => {
	const { box, text } = mount();
	assert.doesNotMatch(run('tree'), /updates/);
	await nextTurn();
	r.setAttribute(box, 'class', 'flex w-20');
	r.setText(text, 'Bye');
	r.setText(text, 'Bye now');
	assert.deepEqual(run('inspect', { id: idOf('<box>') }).updates, { class: 1 });
	assert.deepEqual(run('inspect', { id: idOf('Bye') }).updates, { text: 2 });
});

test('devtools: inspect shows the requested layout, listeners and parent', () => {
	const { box } = mount();
	const handler = () => {};
	r.addEventListener(box, 'click', handler);
	const seen = run('inspect', { id: idOf('<box>') });
	assert.equal(seen.layout.asked.display, 'flex');
	assert.equal(seen.layout.asked.width, 160);
	assert.deepEqual(seen.listeners, { click: 1 });
	r.removeEventListener(box, 'click', handler);
	assert.deepEqual(run('inspect', { id: seen.id }).listeners, {});
	assert.equal(run('inspect', { id: idOf('Hello') }).layout.parent.id, seen.id);
});

test('devtools: inspect warns where the Svelte and QML trees disagree', () => {
	const { box } = mount();
	const id = idOf('<box>');
	const warnings = () => run('inspect', { id }).warnings.join('\n');
	r.setAttribute(box, 'style', 'color: red');
	r.setAttribute(box, 'x', 12);
	r.removeAttribute(box, 'x');
	assert.match(warnings(), /style is ignored/);
	assert.match(warnings(), /x was removed.*12/);
	r.setAttribute(box, 'x', 3);
	assert.doesNotMatch(warnings(), /x was removed/);
});

test('devtools: password text stays out of tree and inspect', () => {
	const { box } = mount();
	const input = r.createElement('input');
	r.setAttribute(input, 'type', 'password');
	r.setAttribute(input, 'value', 'hunter2');
	r.insert(box, input, null);
	assert.doesNotMatch(run('tree'), /hunter2/);
	assert.doesNotMatch(JSON.stringify(run('inspect', { id: idOf('<input>') })), /hunter2/);
});

test('devtools: click aims at the middle and says who got it', () => {
	const { box, label } = mount();
	const id = idOf('<box>');
	Object.assign(box.item, { x: 10, y: 20, width: 100, height: 40 });
	Object.assign(label.item, { x: 10, y: 20, width: 50, height: 20 });
	const seen = [];
	const receive = (element) => (x, y) => {
		seen.push([x, y]);
		if (element) for (const fn of element.mouseArea.clicked.handlers) fn({ x, y });
	};

	onMouse = receive(null);
	assert.match(run('click', { id }).note, /No element with a click listener/);
	assert.deepEqual(seen, [[60, 40]]);

	r.addEventListener(box, 'click', () => {});
	onMouse = receive(box);
	assert.deepEqual(run('click', { id }), { id, at: { x: 60, y: 40 }, receivedBy: `${id} <box>`, note: undefined });
	assert.equal(run('click', { id: idOf('Hello') }).note, undefined, "a button's label stands for the button");

	r.addEventListener(label, 'click', () => {});
	assert.match(run('click', { id: idOf('Hello') }).note, /Another element/);

	box.item.x = 1000;
	assert.throws(() => run('click', { id }), /outside the window/);
	box.item.visible = false;
	assert.throws(() => run('click', { id }), /hidden/);
});

test('devtools: an id from before a reload is refused', () => {
	mount();
	const id = idOf('<box>');
	mount();
	assert.throws(() => run('inspect', { id }), /reloaded/);
	assert.throws(() => run('constructor'), /Unknown command/);
});

async function withHub(options, fn) {
	const hub = createHub(options);
	const port = await hub.listen(0);
	const post = (path, body, headers) => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: JSON.stringify(body), headers });
	try {
		await fn({ port, post });
	} finally {
		hub.close();
	}
}

test('devtools hub: passes a call to the app and its answer back', () =>
	withHub({}, async ({ port, post }) => {
		const { session: mine } = await (await post('/app', {})).json();
		const poll = post('/app', { session: mine });
		const answer = call('tree', { depth: 1 }, port);
		const { commands: [command] } = await (await poll).json();
		assert.deepEqual([command.method, command.params], ['tree', { depth: 1 }]);
		const next = post('/app', { session: mine, results: [{ id: command.id, value: 'ok' }] });
		assert.equal(await answer, 'ok');
		// A newer window takes over, and the old one is told to stop.
		await post('/app', {});
		assert.equal((await next).status, 410);
		assert.equal((await post('/app', { session: mine })).status, 410);
	}));

test('devtools hub: says when no app is connected or it does not answer', () =>
	withHub({ appMs: 30, answerMs: 30 }, async ({ port, post }) => {
		await assert.rejects(call('tree', {}, port), /No app is connected/);
		const { session: mine } = await (await post('/app', {})).json();
		const poll = post('/app', { session: mine });
		await assert.rejects(call('tree', {}, port), /did not answer/);
		await poll;
	}));

test('devtools hub: refuses requests a web page could send', () =>
	withHub({}, async ({ post }) => {
		assert.equal((await post('/call', { method: 'tree' }, { Origin: 'http://example.com' })).status, 403);
	}));

test('devtools mcp: lists its tools and reports failures as tool errors', async () => {
	assert.deepEqual((await handle({ method: 'tools/list' })).tools, tools);
	const ok = await handle({ method: 'tools/call', params: { name: 'tree' } }, async () => 'lines');
	assert.equal(ok.content[0].text, 'lines');
	const failed = await handle({ method: 'tools/call', params: { name: 'tree' } }, async () => { throw new Error('gone'); });
	assert.deepEqual([failed.isError, failed.content[0].text], [true, 'gone']);
	await assert.rejects(handle({ method: 'tools/call', params: { name: 'rm' } }), /Unknown tool/);
});

test('devtools mcp: a screenshot comes back as an image and leaves no file', async () => {
	let path;
	const shoot = (save) => handle({ method: 'tools/call', params: { name: 'screenshot' } }, async (_name, args) => {
		path = args.path;
		if (save) writeFileSync(path, 'png');
	});
	assert.deepEqual((await shoot(true)).content, [{ type: 'image', data: Buffer.from('png').toString('base64'), mimeType: 'image/png' }]);
	assert.equal(existsSync(path), false);
	assert.equal((await shoot(false)).isError, true);
});
