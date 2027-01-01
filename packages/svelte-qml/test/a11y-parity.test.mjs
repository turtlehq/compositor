import test from 'node:test';
import assert from 'node:assert/strict';

const a11yCalls = [];
globalThis.Qt = {
	createQmlObject(qml, parent, id) {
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
				setCheckable() {},
				setChecked() {},
				setExpanded() {},
				setSelected() {},
				setPressed() {},
				setIgnored() {},
			};
		}
		return { parent };
	},
};

const { setHolder } = await import('../src/qt.js');
setHolder({ _parking: true });

const {
	ROLE_MAP,
	applyA11yAttribute,
	registerElementId,
	collectSubtreeText,
	resolveAccessibleNameAndDescription,
	resetA11yBridge,
} = await import('../src/a11y.js');

test('ROLE_MAP includes grid and heading roles for calendar and dialog chrome', () => {
	assert.equal(ROLE_MAP.heading, 54);
	assert.equal(ROLE_MAP.grid, 58);
	assert.equal(ROLE_MAP.gridcell, 57);
	assert.equal(ROLE_MAP.columnheader, 56);
	assert.equal(ROLE_MAP.row, 55);
});

test('aria-labelledby resolves text from registered ids', () => {
	resetA11yBridge();
	a11yCalls.length = 0;
	const item = {};
	const title = {
		type: 'element',
		item: {},
		attributes: { id: 'bits-dialog-title' },
		children: [{ type: 'text', data: 'Bits Dialog' }],
	};
	registerElementId(title, 'bits-dialog-title');

	const dialog = {
		type: 'element',
		item,
		attributes: { 'aria-labelledby': 'bits-dialog-title' },
		children: [],
	};
	applyA11yAttribute(dialog, 'aria-labelledby', 'bits-dialog-title');

	assert.equal(collectSubtreeText(title), 'Bits Dialog');
	assert.equal(dialog.a11y.resolvedName, 'Bits Dialog');
	assert.ok(a11yCalls.some(([k, , v]) => k === 'name' && v === 'Bits Dialog'));
});

test('aria-haspopup is stored without throwing (Qt bridge may not map)', () => {
	resetA11yBridge();
	const el = { type: 'element', item: {}, attributes: {}, children: [] };
	applyA11yAttribute(el, 'aria-haspopup', 'menu');
	assert.equal(el.a11y.haspopup, 'menu');
});

test('gridcell role maps to Qt cell role id', () => {
	resetA11yBridge();
	a11yCalls.length = 0;
	const el = { type: 'element', item: {}, attributes: {}, children: [] };
	applyA11yAttribute(el, 'role', 'gridcell');
	assert.equal(el.a11y.qtRole, ROLE_MAP.gridcell);
	assert.ok(a11yCalls.some(([k, , v]) => k === 'role' && v === ROLE_MAP.gridcell));
});

test('explicit aria-label still resolves when no labelledby', () => {
	resetA11yBridge();
	const el = { type: 'element', item: {}, attributes: {}, children: [] };
	applyA11yAttribute(el, 'aria-label', 'Close');
	resolveAccessibleNameAndDescription(el);
	assert.equal(el.a11y.resolvedName, 'Close');
});