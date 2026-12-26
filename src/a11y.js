// ARIA role / aria-* -> Qt Quick Accessible.* mapper (Phase 1B §4).
// Uses a single shared QML bridge object (created lazily) so setting
// Accessible attached properties incurs zero per-element QML object overhead.
import { holder } from './qt.js';

// Verified against Qt 6.12.1 Accessible.Role enum values.
export const ROLE_MAP = {
	button: 43,
	dialog: 18,
	alertdialog: 8,
	menu: 11,
	menuitem: 12,
	tablist: 60,
	tab: 37,
	tabpanel: 16,
	switch: 44,
	checkbox: 44,
	radio: 45,
	slider: 51,
	combobox: 46,
	listbox: 33,
	option: 34,
	tooltip: 13,
	separator: 21,
	textbox: 42,
	region: 20
};

let bridge = null;
let bridgeFailed = false;

function getBridge() {
	if (bridge || bridgeFailed) return bridge;
	if (typeof Qt === 'undefined' || typeof Qt.createQmlObject !== 'function') {
		bridgeFailed = true;
		return null;
	}
	try {
		bridge = Qt.createQmlObject(
			`import QtQuick
			QtObject {
				function setRole(t, v) { t.Accessible.role = v }
				function setName(t, v) { t.Accessible.name = v }
				function setDesc(t, v) { t.Accessible.description = v }
				function setCheckable(t, v) { t.Accessible.checkable = v }
				function setChecked(t, v) { t.Accessible.checked = v }
				function setExpanded(t, v) { t.Accessible.expanded = v }
				function setSelected(t, v) { t.Accessible.selected = v }
				function setPressed(t, v) { t.Accessible.pressed = v }
				function setIgnored(t, v) { t.Accessible.ignored = v }
				function attachKeys(t, forwardee) { t.Keys.forwardTo = [forwardee].concat(Array.from(t.Keys.forwardTo)) }
			}`,
			holder(),
			'svelte-qml:a11y-bridge'
		);
	} catch {
		bridgeFailed = true;
	}
	return bridge;
}

export function getA11yBridge() {
	return getBridge();
}

export function resetA11yBridge() {
	bridge = null;
	bridgeFailed = false;
}

export function attachKeysForwarder(item, forwardee) {
	const b = getBridge();
	if (b && typeof b.attachKeys === 'function') {
		b.attachKeys(item, forwardee);
		return true;
	}
	return false;
}

function asBool(v) {
	return v === true || v === 'true';
}

export function isA11yAttribute(name) {
	return name === 'role' || name.startsWith('aria-');
}

export function applyA11yAttribute(element, name, value) {
	if (!element.a11y) element.a11y = {};
	const item = element.item;
	const b = getBridge();

	if (name === 'role') {
		const roleId = value != null ? (ROLE_MAP[String(value)] ?? null) : null;
		element.a11y.role = value ?? null;
		element.a11y.qtRole = roleId;
		if (b && item && roleId !== null) b.setRole(item, roleId);
		return;
	}

	if (name === 'aria-label') {
		const str = value == null ? '' : String(value);
		element.a11y.name = str;
		if (b && item) b.setName(item, str);
		return;
	}

	if (name === 'aria-description') {
		const str = value == null ? '' : String(value);
		element.a11y.description = str;
		if (b && item) b.setDesc(item, str);
		return;
	}

	if (name === 'aria-checked') {
		const checked = asBool(value);
		element.a11y.checkable = value != null;
		element.a11y.checked = checked;
		if (b && item) {
			b.setCheckable(item, value != null);
			b.setChecked(item, checked);
		}
		return;
	}

	if (name === 'aria-expanded') {
		const expanded = asBool(value);
		element.a11y.expanded = expanded;
		if (b && item) b.setExpanded(item, expanded);
		return;
	}

	if (name === 'aria-selected') {
		const selected = asBool(value);
		element.a11y.selected = selected;
		if (b && item) b.setSelected(item, selected);
		return;
	}

	if (name === 'aria-pressed') {
		const pressed = asBool(value);
		element.a11y.pressed = pressed;
		if (b && item) b.setPressed(item, pressed);
		return;
	}

	if (name === 'aria-hidden') {
		const hidden = asBool(value);
		element.a11y.ignored = hidden;
		if (b && item) b.setIgnored(item, hidden);
		return;
	}

	if (name === 'aria-disabled') {
		const disabled = asBool(value);
		element.a11y.disabled = disabled;
		if (b && item) b.setIgnored(item, false);
		return;
	}

	if (name === 'aria-valuenow' || name === 'aria-valuemin' || name === 'aria-valuemax') {
		element.a11y[name] = value != null ? Number(value) : null;
	}
}
