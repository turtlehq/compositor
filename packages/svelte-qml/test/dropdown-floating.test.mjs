import test from 'node:test';
import assert from 'node:assert/strict';

// ---------- Web platform: getRect(rendererNode) ----------

function mockDomEl() {
	return {
		left: 40,
		top: 60,
		width: 176,
		height: 120,
		getBoundingClientRect() {
			return this;
		}
	};
}

test('platform-web: getRect uses renderer node .item DOM geometry', async () => {
	const app = mockDomEl();
	app.left = 10;
	app.top = 20;
	app.width = 500;
	app.height = 400;
	globalThis.document = {
		getElementById: (id) => (id === 'app' ? app : null)
	};

	const { getRect } = await import('../src/platform-web.js');
	const rendererNode = {
		type: 'element',
		item: {
			left: 50,
			top: 80,
			width: 176,
			height: 88,
			getBoundingClientRect() {
				return this;
			}
		}
	};

	const r = getRect(rendererNode);
	assert.equal(r.x, 40);
	assert.equal(r.y, 60);
	assert.ok(r.width > 0);
	assert.ok(r.height > 0);
});

// ---------- QML portal: floating panel keeps x/y ----------

function makeSignal() {
	const listeners = new Set();
	return {
		connect(fn) { listeners.add(fn); },
		disconnect(fn) { listeners.delete(fn); }
	};
}

function makeNode(name, parent = null) {
	const node = {
		type: 'element',
		name,
		parent,
		children: [],
		attributes: {},
		layout: {},
		item: {
			x: 0, y: 0, width: 0, height: 0,
			visible: true, enabled: true, opacity: 1, color: 'transparent',
			border: { width: 0, color: '#000000' },
			focus: false,
			forceActiveFocus() { this.focus = true; }
		}
	};
	if (parent) parent.children.push(node);
	return node;
}

test('layout: portal floating menu keeps programmatic x/y after flushLayout', async () => {
	globalThis.Qt = {
		createQmlObject() {
			return { dpr: 1, dprChanged: makeSignal(), destroy() {} };
		}
	};
	const { setHolder } = await import('../src/qt.js');
	setHolder({ _parking: true });

	const { flushLayout, registerPortal, registerRoot, unregisterPortal, unregisterRoot } = await import('../src/layout.js');

	const stage = { width: 560, height: 460, widthChanged: makeSignal(), heightChanged: makeSignal() };
	const root = { type: 'fragment', item: stage, children: [] };
	const portal = makeNode('portal');
	const menu = makeNode('box', portal);
	menu.layout = { display: 'flex', flexDirection: 'column', position: 'absolute', width: 176 };
	menu.attributes.x = 100;
	menu.attributes.y = 120;
	const row = makeNode('button', menu);
	row.layout = { height: 32 };

	registerRoot(root);
	registerPortal(portal);
	flushLayout();

	assert.equal(menu.item.x, 100);
	assert.equal(menu.item.y, 120);
	assert.ok(menu.item.width > 0);
	assert.ok(menu.item.height > 0);

	unregisterPortal(portal);
	unregisterRoot(root);
});