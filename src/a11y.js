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
	menuitemcheckbox: 12,
	menuitemradio: 12,
	menubar: 2,
	toolbar: 22,
	link: 30,
	tablist: 60,
	tab: 37,
	tabpanel: 16,
	group: 20,
	radiogroup: 20,
	progressbar: 48,
	meter: 48,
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
	region: 20,
	heading: 54,
	grid: 58,
	row: 55,
	columnheader: 56,
	gridcell: 57,
};

/** @type {Map<string, object>} */
const idRegistry = new Map();
/** @type {Map<string, Set<object>>} */
const labelWatchers = new Map();

/** @type {Map<string, object>} from an id to the <label for> it */
const labels = new Map();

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
	idRegistry.clear();
	labelWatchers.clear();
	labels.clear();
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

function parseIdList(value) {
	if (value == null || value === false) return [];
	return String(value).split(/\s+/).filter(Boolean);
}

/** @param {object} element */
export function collectSubtreeText(element) {
	if (!element || element.type !== 'element') return '';
	let text = '';
	const walk = (node) => {
		if (node.type === 'text') text += node.data;
		for (const child of node.children ?? []) walk(child);
	};
	walk(element);
	return text.trim();
}

function resolveNameFromIds(idString) {
	return parseIdList(idString)
		.map((id) => collectSubtreeText(idRegistry.get(id)))
		.filter(Boolean)
		.join(' ');
}

function updateLabelWatchers(element) {
	const prev = element._watchedLabelIds ?? [];
	for (const id of prev) {
		labelWatchers.get(id)?.delete(element);
	}
	const ids = [
		...parseIdList(element.attributes?.['aria-labelledby']),
		...parseIdList(element.attributes?.['aria-describedby']),
	];
	element._watchedLabelIds = ids;
	for (const id of ids) {
		if (!labelWatchers.has(id)) labelWatchers.set(id, new Set());
		labelWatchers.get(id).add(element);
	}
}

/** @param {object} element */
export function resolveAccessibleNameAndDescription(element) {
	if (!element?.a11y) element.a11y = {};
	const item = element.item;
	const b = getBridge();

	const labelledby = element.attributes?.['aria-labelledby'];
	const describedby = element.attributes?.['aria-describedby'];
	const explicitLabel = element.attributes?.['aria-label'];
	const explicitDesc = element.attributes?.['aria-description'];

	let name = '';
	if (labelledby) name = resolveNameFromIds(labelledby);
	else if (explicitLabel != null && explicitLabel !== false) name = String(explicitLabel);
	else if (labels.has(element.a11y.domId)) name = collectSubtreeText(labels.get(element.a11y.domId));

	let description = '';
	if (describedby) description = resolveNameFromIds(describedby);
	else if (explicitDesc != null && explicitDesc !== false) description = String(explicitDesc);

	element.a11y.resolvedName = name;
	element.a11y.resolvedDescription = description;

	if (b && item) {
		if (name) b.setName(item, name);
		if (description) b.setDesc(item, description);
	}
}

/** @param {string} id */
export function notifyIdLabelSourceChanged(id) {
	const watchers = labelWatchers.get(id);
	if (!watchers) return;
	for (const el of watchers) resolveAccessibleNameAndDescription(el);
}

/** @param {string} id */
export const elementById = (id) => idRegistry.get(id);

/** `<label for>`: gives the element with that id its name. */
export function registerLabelFor(label, id) {
	if (labels.get(label._labelFor) === label) labels.delete(label._labelFor);
	label._labelFor = id ? String(id) : null;
	if (!id) return;
	labels.set(label._labelFor, label);
	// Its text comes after its attributes.
	queueMicrotask(() => nameLabelled(label));
}

/** A <label> has a new text, or a new element to name. */
export function nameLabelled(label) {
	const target = elementById(label._labelFor);
	if (target) resolveAccessibleNameAndDescription(target);
}

/** @param {object} element @param {string | null | undefined} id */
export function registerElementId(element, id) {
	if (!element.a11y) element.a11y = {};
	const prev = element.a11y.domId;
	if (prev && idRegistry.get(prev) === element) idRegistry.delete(prev);
	const next = id != null && id !== false && String(id) ? String(id) : null;
	element.a11y.domId = next;
	if (next) idRegistry.set(next, element);
	if (labels.has(next)) resolveAccessibleNameAndDescription(element);
	if (prev && prev !== next) notifyIdLabelSourceChanged(prev);
	if (next) notifyIdLabelSourceChanged(next);
}

/** @param {object} element */
export function unregisterA11yElement(element) {
	if (element?._labelFor) registerLabelFor(element, null);
	if (!element?.a11y) return;
	if (element.a11y.domId && idRegistry.get(element.a11y.domId) === element) {
		const id = element.a11y.domId;
		idRegistry.delete(id);
		notifyIdLabelSourceChanged(id);
	}
	const watched = element._watchedLabelIds ?? [];
	for (const id of watched) labelWatchers.get(id)?.delete(element);
}

export function isA11yAttribute(name) {
	return name === 'role' || name.startsWith('aria-');
}

export function applyA11yAttribute(element, name, value) {
	if (!element.a11y) element.a11y = {};
	if (!element.attributes) element.attributes = {};
	if (value == null || value === false) delete element.attributes[name];
	else element.attributes[name] = value;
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
		element.a11y.label = value == null ? null : String(value);
		resolveAccessibleNameAndDescription(element);
		return;
	}

	if (name === 'aria-description') {
		element.a11y.description = value == null ? null : String(value);
		resolveAccessibleNameAndDescription(element);
		return;
	}

	if (name === 'aria-labelledby') {
		element.a11y.labelledby = value == null ? null : String(value);
		updateLabelWatchers(element);
		resolveAccessibleNameAndDescription(element);
		return;
	}

	if (name === 'aria-describedby') {
		element.a11y.describedby = value == null ? null : String(value);
		updateLabelWatchers(element);
		resolveAccessibleNameAndDescription(element);
		return;
	}

	if (name === 'aria-level') {
		element.a11y.level = value != null ? Number(value) : null;
		return;
	}

	if (name === 'aria-haspopup') {
		element.a11y.haspopup = value == null ? null : String(value);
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