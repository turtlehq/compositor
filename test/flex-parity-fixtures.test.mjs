import test from 'node:test';
import assert from 'node:assert/strict';
import { flushLayout, registerRoot, unregisterRoot } from '../src/layout.js';

const signal = { connect() {}, disconnect() {} };

function el(layout = {}, children = [], item = {}) {
	return {
		type: 'element',
		name: 'box',
		attributes: {},
		layout,
		children,
		item: {
			x: 0,
			y: 0,
			width: 0,
			height: 0,
			implicitWidth: 0,
			implicitHeight: 0,
			visible: true,
			clip: false,
			widthChanged: signal,
			heightChanged: signal,
			...item
		}
	};
}

const text = (w, h) => el({}, [], { implicitWidth: w, implicitHeight: h });
const col = (layout, children, item) =>
	el({ display: 'flex', flexDirection: 'column', ...layout }, children, item);
const row = (layout, children, item) =>
	el({ display: 'flex', flexDirection: 'row', ...layout }, children, item);

const flex1 = { flexGrow: 1, flexShrink: 1, flexBasis: 0 };
const full = { width: 'full', height: 'full' };

function render(node, width, height) {
	const root = {
		type: 'fragment',
		children: [node],
		item: { width, height, widthChanged: signal, heightChanged: signal }
	};
	registerRoot(root);
	flushLayout();
	return {
		done() {
			unregisterRoot(root);
		}
	};
}

/** Tasks-shaped: header + scroll list + composer footer inside flex-1 tab. */
function tasksTree() {
	const header = row({}, [text(200, 24)]);
	const list = col({ ...flex1, minHeight: 0, scrollY: true }, [el({ height: 800 })], { clip: true });
	list.scrollView = {};
	const composer = row({}, [text(300, 36)]);
	const tab = col({ ...flex1, minHeight: 0 }, [header, list, composer]);
	const shell = col({ ...full, minHeight: 0 }, [tab]);
	return { shell, tab, list, composer };
}

/** Bits Menus-shaped: toolbar + horizontal splitter filling remainder. */
function splitterTree() {
	const toolbar = row({}, [text(120, 28)]);
	const firstPane = col({ ...flex1 }, [text(80, 40)]);
	const firstWrap = el({ width: 168, flexShrink: 0 }, [firstPane]);
	const handle = el({ width: 8 });
	const secondPane = col({ ...flex1 }, [text(80, 40)]);
	const secondWrap = el({ ...flex1 }, [secondPane]);
	const group = row({ display: 'flex', flexDirection: 'row', ...flex1 }, [firstWrap, handle, secondWrap], {
		clip: true
	});
	const tab = col({ ...flex1, minHeight: 0 }, [toolbar, group]);
	const shell = col({ ...full, minHeight: 0 }, [tab]);
	return { shell, tab, toolbar, group, firstWrap, secondWrap };
}

test('flex parity: Tasks composer sits at bottom of tab column (560×460)', () => {
	const { shell, tab, list, composer } = tasksTree();
	const view = render(shell, 560, 460);

	assert.ok(list.item.height > 100, 'list should absorb free space');
	const innerBottom = tab.item.y + tab.item.height;
	const composerBottom = composer.item.y + composer.item.height;
	assert.ok(
		Math.abs(composerBottom - innerBottom) <= 2,
		`composer bottom ${composerBottom} vs tab bottom ${innerBottom}`
	);

	view.done();
});

/** App shell tab bar: flex-1 tab strip wraps; body must start below full strip height. */
function appTabBarTree() {
	const mkTab = (label, w = 68, h = 28) => {
		const labelNode = text(w - 24, 14);
		return el({ flexShrink: 0 }, [labelNode], { implicitWidth: w, implicitHeight: h });
	};
	const tabs = ['Counter', 'Flexbox', 'Stopwatch', 'Tasks', 'FX', 'P1', 'Bits'].map((l) => mkTab(l));
	const tabStrip = row(
		{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', ...flex1, minWidth: 0, gap: 4 },
		tabs
	);
	const brand = text(64, 14);
	const header = row({ display: 'flex', flexDirection: 'row', alignItems: 'flex-start', gap: 12 }, [tabStrip, brand]);
	const divider = el({}, [], { implicitHeight: 1, height: 1 });
	const body = col({ ...flex1, minHeight: 0 }, [text(40, 20)]);
	const shell = col({ ...full, minHeight: 0, gap: 16 }, [header, divider, body]);
	return { shell, header, tabStrip, body };
}

test('flex parity: wrapped tab strip does not let body overlap second tab row', () => {
	const { shell, header, tabStrip, body } = appTabBarTree();
	const view = render(shell, 520, 460);

	assert.ok(tabStrip.item.height > 44, `tab strip height ${tabStrip.item.height} should wrap to two rows`);
	const headerBottom = header.item.y + header.item.height;
	assert.ok(
		body.item.y >= headerBottom - 2,
		`body y ${body.item.y} should start below header bottom ${headerBottom}`
	);

	view.done();
});

test('flex parity: Bits splitter group fills tab height (560×400)', () => {
	const { shell, group, firstWrap, secondWrap } = splitterTree();
	const view = render(shell, 560, 400);

	assert.ok(group.item.height >= 300, `group height ${group.item.height}`);
	assert.ok(firstWrap.item.height >= 120, `first pane height ${firstWrap.item.height}`);
	assert.ok(secondWrap.item.height >= 120, `second pane height ${secondWrap.item.height}`);

	view.done();
});

/** Bits tab mounts Toast.Viewport portal as sibling of the main column (always on). */
test('flex parity: toast viewport portal does not participate in tab flex', () => {
	const { tab, group, toolbar } = splitterTree();
	const inner = col({ width: 'full', height: 'full', justifyContent: 'flex-end' }, []);
	const portal = el({}, [inner], { implicitWidth: 560, implicitHeight: 460 });
	portal.isPortal = true;
	const shell = col({ ...full, minHeight: 0 }, [tab, portal]);

	const view = render(shell, 560, 400);

	assert.ok(toolbar.item.y <= 4, `toolbar y ${toolbar.item.y} should stay at top`);
	assert.ok(group.item.height >= 300, `splitter group height ${group.item.height}`);

	view.done();
});

/** Tooltip.Portal mounts inside the menus toolbar row while hover is open. */
test('flex parity: tooltip portal in toolbar row does not collapse menus layout', () => {
	const dup = el({ flexShrink: 0 }, [text(72, 28)]);
	const hover = el({ flexShrink: 0 }, [text(56, 28)]);
	const tip = el({ position: 'absolute' }, [text(160, 20)], { implicitWidth: 160, implicitHeight: 20 });
	const tipPortal = el({}, [tip], { implicitWidth: 560, implicitHeight: 460 });
	tipPortal.isPortal = true;
	const toolbar = row({ display: 'flex', flexDirection: 'row', gap: 8 }, [dup, hover, tipPortal]);
	const splitLabel = text(72, 16);
	const header = row({ justifyContent: 'space-between' }, [toolbar, splitLabel]);
	const group = row({ display: 'flex', flexDirection: 'row', ...flex1 }, [el({ width: 168 }, [text(80, 40)]), el({ width: 8 }), el({ ...flex1 }, [text(80, 40)])], {
		clip: true
	});
	const tab = col({ ...flex1, minHeight: 0 }, [header, group]);

	const view = render(tab, 560, 400);

	assert.ok(dup.item.y <= 8, `dropdown row y ${dup.item.y}`);
	assert.ok(group.item.height >= 300, `splitter group height ${group.item.height}`);
	assert.ok(header.item.y <= 4, `menus header y ${header.item.y}`);

	view.done();
});