import test from 'node:test';
import assert from 'node:assert/strict';

function makeSignal() {
	const listeners = new Set();
	return {
		connect(fn) { listeners.add(fn); },
		disconnect(fn) { listeners.delete(fn); },
		emit(...args) { for (const fn of listeners) fn(...args); }
	};
}

// Track Accessible.* calls from a11y bridge
const a11yCalls = [];
globalThis.Qt = {
	createQmlObject(qml) {
		if (qml.includes('Accessible.role')) {
			return {
				setRole(t, v) { a11yCalls.push(['role', t, v]); },
				setName(t, v) { a11yCalls.push(['name', t, v]); },
				setDesc(t, v) { a11yCalls.push(['desc', t, v]); },
				setCheckable(t, v) { a11yCalls.push(['checkable', t, v]); },
				setChecked(t, v) { a11yCalls.push(['checked', t, v]); },
				setExpanded(t, v) { a11yCalls.push(['expanded', t, v]); },
				setSelected(t, v) { a11yCalls.push(['selected', t, v]); },
				setPressed(t, v) { a11yCalls.push(['pressed', t, v]); },
				setIgnored(t, v) { a11yCalls.push(['ignored', t, v]); },
				attachKeys() {}
			};
		}
		return { dpr: 1, dprChanged: makeSignal(), destroy() {} };
	}
};

const { setHolder } = await import('../src/qt.js');
setHolder({ _parking: true });

const {
	addNodeListener,
	clearEventState,
	dispatchEvent,
	onWindowKeyDown,
	onWindowPointerDown,
	releasePointerCapture,
	setPointerCapture
} = await import('../src/events.js');
const { applyA11yAttribute, ROLE_MAP, resetA11yBridge } = await import('../src/a11y.js');
const { applyClasses } = await import('../src/tw.js');
const { flushLayout, registerPortal, registerRoot, unregisterPortal, unregisterRoot } = await import('../src/layout.js');
const { fromQml } = await import('../src/from-qml.js');
const { contains, focus, blur, getActiveNode, getFocusableDescendants, scrollIntoView } = await import('../src/platform.js');

// Pure computeFloatingPosition math (no Svelte runes needed to import directly)
const { bindFloatingPosition, computeFloatingPosition } = await import('../src/bits/behaviors/floating.svelte.js');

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

// ---------- 1. DOM-faithful Event Dispatch ----------

test('events: capture -> target -> bubble order, stopPropagation, preventDefault, qtEvent.accepted', () => {
	clearEventState();
	const root = makeNode('root');
	const mid = makeNode('mid', root);
	const leaf = makeNode('leaf', mid);

	const log = [];
	addNodeListener(root, 'clickcapture', () => log.push('root:capture'));
	addNodeListener(mid, 'clickcapture', () => log.push('mid:capture'));
	addNodeListener(leaf, 'click', () => log.push('leaf:bubble'));
	addNodeListener(mid, 'click', () => log.push('mid:bubble'));
	addNodeListener(root, 'click', () => log.push('root:bubble'));

	const qtEv = { accepted: false };
	dispatchEvent(leaf, 'click', { button: 0 }, qtEv);
	assert.deepEqual(log, ['root:capture', 'mid:capture', 'leaf:bubble', 'mid:bubble', 'root:bubble']);
	assert.equal(qtEv.accepted, false);

	// stopPropagation halts remaining listeners and sets qtEv.accepted = true
	log.length = 0;
	const stopLeaf = makeNode('stopLeaf', mid);
	addNodeListener(stopLeaf, 'click', (e) => { log.push('stopLeaf'); e.stopPropagation(); });
	const qtEv2 = { accepted: false };
	dispatchEvent(stopLeaf, 'click', { button: 0 }, qtEv2);
	assert.deepEqual(log, ['root:capture', 'mid:capture', 'stopLeaf']);
	assert.equal(qtEv2.accepted, true);
});

test('events: non-bubbling pointerenter/focus, window listeners, and pointer capture redirect', () => {
	clearEventState();
	const root = makeNode('root');
	const slider = makeNode('slider', root);
	const other = makeNode('other', root);

	let rootSawEnter = false;
	let sliderSawEnter = false;
	addNodeListener(root, 'pointerenter', () => { rootSawEnter = true; });
	addNodeListener(slider, 'pointerenter', () => { sliderSawEnter = true; });
	dispatchEvent(slider, 'pointerenter', {});
	assert.equal(sliderSawEnter, true);
	assert.equal(rootSawEnter, false);

	// Pointer capture redirects pointermove + pointerup fired on `other` to `slider`
	const moves = [];
	let released = false;
	addNodeListener(slider, 'pointermove', (e) => moves.push(e.clientX));
	addNodeListener(slider, 'pointerup', () => { released = true; });

	setPointerCapture(slider);
	dispatchEvent(other, 'pointermove', { clientX: 120 });
	dispatchEvent(other, 'pointermove', { clientX: 180 });
	dispatchEvent(other, 'pointerup', { clientX: 180 });
	// Capture auto-released on pointerup, so subsequent move on `other` does NOT hit `slider`
	dispatchEvent(other, 'pointermove', { clientX: 250 });

	assert.deepEqual(moves, [120, 180]);
	assert.equal(released, true);

	// Window listeners receive Escape & pointerdown
	let escFired = false;
	const unsub = onWindowKeyDown((e) => { if (e.key === 'Escape') escFired = true; });
	dispatchEvent(other, 'keydown', { key: 'Escape' });
	assert.equal(escFired, true);
	unsub();
	releasePointerCapture();
});

// ---------- 2. fromQml fallback ----------

test('fromQml: supports optional fallback for browser prototyping and still throws without it', () => {
	assert.throws(() => fromQml(null, 'volume'), /null\/undefined/);

	const store = fromQml(null, 'volume', 0.75);
	const vals = [];
	const unsub = store.subscribe((v) => vals.push(v));
	assert.deepEqual(vals, [0.75]);
	unsub();

	const partialObj = { volume: 0.4 };
	const store2 = fromQml(partialObj, 'volume', 0.75);
	const vals2 = [];
	store2.subscribe((v) => vals2.push(v))();
	assert.deepEqual(vals2, [0.4]);
});

// ---------- 3. Accessibility & data-[attr] variants ----------

test('a11y: role and aria-* map to Qt Accessible.* properties', () => {
	resetA11yBridge();
	a11yCalls.length = 0;
	const btn = makeNode('button');
	applyA11yAttribute(btn, 'role', 'switch');
	applyA11yAttribute(btn, 'aria-label', 'Dark Mode');
	applyA11yAttribute(btn, 'aria-checked', true);
	applyA11yAttribute(btn, 'aria-valuenow', 42);

	assert.equal(btn.a11y.qtRole, ROLE_MAP.switch);
	assert.equal(btn.a11y.label, 'Dark Mode');
	assert.equal(btn.a11y.resolvedName, 'Dark Mode');
	assert.equal(btn.a11y.checked, true);
	assert.equal(btn.a11y['aria-valuenow'], 42);
	assert.ok(a11yCalls.some(([k, , v]) => k === 'role' && v === 44));
	assert.ok(a11yCalls.some(([k, , v]) => k === 'name' && v === 'Dark Mode'));
	assert.ok(a11yCalls.some(([k, , v]) => k === 'checked' && v === true));
});

test('tw: data-[key] and data-[key=val] variants react to attribute changes', () => {
	const el = makeNode('button');
	const assign = (node, key, val) => {
		const path = key.split('.');
		let t = node.item;
		for (const p of path.slice(0, -1)) t = t[p];
		t[path[path.length - 1]] = val;
	};
	el.attributes.class = 'bg-zinc-800 data-[state=open]:bg-blue-500 data-[selected]:border-emerald-400';
	applyClasses(el, assign);
	assert.equal(el.item.color, '#27272a');

	el.attributes['data-state'] = 'open';
	el.attributes['data-selected'] = '';
	applyClasses(el, assign);
	assert.equal(el.item.color, '#3b82f6');
	assert.equal(el.item.border.color, '#34d399');

	el.attributes['data-state'] = 'closed';
	delete el.attributes['data-selected'];
	applyClasses(el, assign);
	assert.equal(el.item.color, '#27272a');
});

// ---------- 4. Portal Layout & Floating & Platform ----------

test('layout: registered <portal> lays out centered Dialog backdrop against stage size', () => {
	const stage = { width: 560, height: 460, widthChanged: makeSignal(), heightChanged: makeSignal() };
	const root = { type: 'fragment', item: stage, children: [] };
	const portal = makeNode('portal');
	const backdrop = makeNode('box', portal);
	backdrop.layout = { display: 'flex', width: 'full', height: 'full', alignItems: 'center', justifyContent: 'center' };
	const modal = makeNode('box', backdrop);
	modal.layout = { width: 320, height: 200 };

	registerRoot(root);
	registerPortal(portal);
	flushLayout();

	assert.equal(portal.item.x, 0);
	assert.equal(portal.item.y, 0);
	assert.equal(backdrop.item.width, 560);
	assert.equal(backdrop.item.height, 460);
	assert.equal(modal.item.x, 120);
	assert.equal(modal.item.y, 130);

	unregisterPortal(portal);
	unregisterRoot(root);
});

test('layout: registered <portal> stacks toast viewport bottom-end with max width cards', () => {
	const stage = { width: 560, height: 460, widthChanged: makeSignal(), heightChanged: makeSignal() };
	const root = { type: 'fragment', item: stage, children: [] };
	const portal = makeNode('portal');
	const viewport = makeNode('box', portal);
	viewport.layout = {
		display: 'flex',
		flexDirection: 'column',
		justifyContent: 'flex-end',
		alignItems: 'flex-end',
		width: 'full',
		height: 'full',
		paddingTop: 16,
		paddingRight: 16,
		paddingBottom: 16,
		paddingLeft: 16,
		gap: 8,
	};
	const card = makeNode('box', viewport);
	card.layout = { width: 'full', maxWidth: 384 };

	registerRoot(root);
	registerPortal(portal);
	flushLayout();

	assert.equal(viewport.item.width, 560);
	assert.equal(viewport.item.height, 460);
	assert.equal(viewport.item.x, 0);
	assert.equal(viewport.item.y, 0);
	assert.ok(card.item.y > 300, `toast card should sit low in the viewport (y=${card.item.y})`);
	assert.ok(card.item.x + card.item.width <= 560, 'toast card should align to the end edge');

	unregisterPortal(portal);
	unregisterRoot(root);
});

test('layout: portal absolute child honors bottom/right offsets', () => {
	const stage = { width: 400, height: 300, widthChanged: makeSignal(), heightChanged: makeSignal() };
	const root = { type: 'fragment', item: stage, children: [] };
	const portal = makeNode('portal');
	const panel = makeNode('box', portal);
	panel.layout = { position: 'absolute', bottom: 12, right: 12, width: 120, height: 48 };

	registerRoot(root);
	registerPortal(portal);
	flushLayout();

	assert.equal(panel.item.x, 400 - 12 - 120);
	assert.equal(panel.item.y, 300 - 12 - 48);

	unregisterPortal(portal);
	unregisterRoot(root);
});

test('floating: positions below anchor, flips to top on bottom overflow, and shifts inside viewport', () => {
	const vp = { width: 560, height: 460 };
	// Plenty of space below -> bottom center
	const p1 = computeFloatingPosition({ x: 200, y: 100, width: 80, height: 30 }, { width: 120, height: 80 }, vp, {
		side: 'bottom', align: 'center', sideOffset: 6
	});
	assert.equal(p1.side, 'bottom');
	assert.equal(p1.x, 180);
	assert.equal(p1.y, 136);

	// Near bottom edge -> flips to top
	const p2 = computeFloatingPosition({ x: 200, y: 410, width: 80, height: 30 }, { width: 120, height: 80 }, vp, {
		side: 'bottom', align: 'center', sideOffset: 6
	});
	assert.equal(p2.side, 'top');
	assert.equal(p2.y, 410 - 80 - 6);

	// Near right edge -> shifts inward within padding
	const p3 = computeFloatingPosition({ x: 500, y: 100, width: 50, height: 30 }, { width: 160, height: 60 }, vp, {
		side: 'bottom', align: 'start', sideOffset: 6, collisionPadding: 8
	});
	assert.equal(p3.x, 560 - 160 - 8);
});

test('floating: a panel that stays put sets its position once, however often the app is laid out', () => {
	const content = makeNode('box');
	Object.assign(content.item, { width: 100, height: 50 });
	const anchor = { x: 40, y: 20, width: 80, height: 30 };
	const seen = [];
	const stop = bindFloatingPosition(() => anchor, () => content, () => ({ align: 'start' }), (pos) => seen.push(pos));
	for (let i = 0; i < 5; i++) flushLayout();
	assert.equal(seen.length, 1);
	anchor.x = 60;
	flushLayout();
	anchor.width = 90; // The panel can be as wide as its anchor.
	flushLayout();
	assert.deepEqual(seen.map((pos) => pos.x), [40, 60, 60]);
	stop();
});

test('platform: contains, focus/blur, getFocusableDescendants, and scrollIntoView', () => {
	clearEventState();
	const container = makeNode('box');
	container.item.height = 100;
	container.scrollView = { contentY: 0, contentHeight: 300, contentX: 0, contentWidth: 200 };

	const b1 = makeNode('button', container);
	const disabledBtn = makeNode('button', container);
	disabledBtn.disabled = true;
	const itemFarDown = makeNode('button', container);
	itemFarDown.item.y = 220;
	itemFarDown.item.height = 40;

	assert.equal(contains(container, b1), true);
	assert.equal(contains(b1, container), false);
	assert.deepEqual(getFocusableDescendants(container), [b1, itemFarDown]);

	focus(b1);
	assert.equal(getActiveNode(), b1);
	blur(b1);
	assert.equal(getActiveNode(), null);

	scrollIntoView(itemFarDown);
	assert.equal(container.scrollView.contentY, 160); // 220 + 40 - 100
});
