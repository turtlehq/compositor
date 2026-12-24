// A Svelte custom renderer whose elements are Qt Quick items.
//
// Svelte works on a tree of four node kinds (fragment, element, text,
// comment). This file keeps that tree as plain objects and mirrors only the
// elements into QML: each element owns one item, created from a cached
// Component of the same type name. Text nodes become the `text` property of
// their parent item; comments are anchors Svelte needs and are never drawn.
import { createRenderer } from 'svelte/renderer';
import { holder } from './qt.js';
import { applyClasses, applyDeferredClasses } from './tw.js';
import { scheduleLayout } from './layout.js';

const components = new Map();

// Svelte reads a capitalized tag as a Svelte component, so QML types are
// written in kebab case (`<mouse-area>`) and named back here.
// Semantic primitives (`<box>`, `<button>`, `<divider>`, `<image>`, `<text>`)
// map to Qt Quick items so the same Svelte source targets both QML and Web.
function qmlType(name) {
	if (name === 'box' || name === 'button' || name === 'divider' || name === 'view') return 'Rectangle';
	if (name === 'image') return 'Image';
	if (name === 'text') return 'Text';
	return name.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase());
}

const TRANSPARENT_RECT_TAGS = new Set(['box', 'button', 'view']);
const POINTER_SIGNALS = new Set(['click', 'press', 'release', 'doubleclick']);

function component(name) {
	let c = components.get(name);
	if (!c) {
		c = Qt.createComponent('QtQuick', qmlType(name));
		// Component.Error; QML type names are not in scope in an ES module.
		if (c.status === 3) throw new Error(`svelte-qml: ${c.errorString()}`);
		components.set(name, c);
	}
	return c;
}

// Svelte event names to Qt signal names, where they differ.
const signals = { click: 'clicked', press: 'pressed', release: 'released', doubleclick: 'doubleClicked' };

// The item a node's children are parented to: an element's own item, or the
// host item of a mounted fragment. Null while the subtree is detached.
function itemOf(node) {
	return node ? (node.item ?? null) : null;
}

function syncText(element) {
	if (element.type !== 'element' || !('text' in element.item)) return;
	let text = '';
	for (const child of element.children) if (child.type === 'text') text += child.data;
	element.item.text = text;
}

// Values that name the item's parent, for anchors.fill="parent" and the like,
// can only be resolved once the item has one.
function resolve(element, value) {
	if (value === 'parent') return element.item.parent;
	return value;
}

function assign(element, key, value) {
	const path = key.split('.');
	let target = element.item;
	for (const part of path.slice(0, -1)) target = target[part];
	target[path[path.length - 1]] = resolve(element, value);
}

function applyDeferred(element) {
	applyDeferredClasses(element, assign);
	for (const [key, value] of Object.entries(element.attributes)) {
		if (value === 'parent') assign(element, key, value);
	}
}

// QML positioners (Column, Row) lay children out in parent order, and
// reparenting always appends, so re-append every element after `from`.
function reorder(parent, from) {
	const host = itemOf(parent);
	if (!host) return;
	let after = false;
	for (const child of parent.children) {
		if (child === from) {
			after = true;
			continue;
		}
		if (after && child.type === 'element') {
			child.item.parent = holder();
			child.item.parent = host;
		}
	}
}

function attach(parent, node) {
	const host = itemOf(parent);
	if (node.type === 'element' && host) {
		node.item.parent = host;
		applyDeferred(node);
	}
}

export default createRenderer({
	createFragment() {
		return { type: 'fragment', children: [], parent: null, item: null };
	},
	createElement(name) {
		const item = component(name).createObject(holder());
		if (!item) throw new Error(`svelte-qml: could not create ${name}`);
		if (TRANSPARENT_RECT_TAGS.has(name)) {
			item.color = 'transparent';
		} else if (name === 'divider') {
			item.color = '#27272a';
			item.height = 1;
		}
		return { type: 'element', name, item, attributes: {}, listeners: new Map(), children: [], parent: null };
	},
	createText(data) {
		return { type: 'text', data, parent: null };
	},
	createComment(data) {
		return { type: 'comment', data, parent: null };
	},
	getNodeType(node) {
		return node.type;
	},
	getText(node) {
		return node.data;
	},
	setText(node, text) {
		node.data = text;
		if (node.parent) syncText(node.parent);
		scheduleLayout();
	},
	getAttribute(element, name) {
		return element.attributes[name] ?? null;
	},
	setAttribute(element, name, value) {
		element.attributes[name] = value;
		if (name === 'class') {
			applyClasses(element, assign);
			return;
		}
		if (name === 'style') return;
		const prop = element.name === 'image' && name === 'src' ? 'source' : name;
		if (value === 'parent' && !element.item.parent) return;
		assign(element, prop, value);
		scheduleLayout();
	},
	removeAttribute(element, name) {
		delete element.attributes[name];
		if (name === 'class') applyClasses(element, assign);
		else scheduleLayout();
	},
	hasAttribute(element, name) {
		return name in element.attributes;
	},
	getFirstChild(node) {
		return node.children[0] ?? null;
	},
	getLastChild(node) {
		return node.children[node.children.length - 1] ?? null;
	},
	getNextSibling(node) {
		const siblings = node.parent?.children ?? [];
		return siblings[siblings.indexOf(node) + 1] ?? null;
	},
	getParent(node) {
		return node.parent;
	},
	insert(parent, node, anchor) {
		const nodes = node.type === 'fragment' ? node.children.splice(0) : [node];
		for (const child of nodes) this.remove(child);
		const index = anchor ? parent.children.indexOf(anchor) : parent.children.length;
		parent.children.splice(index, 0, ...nodes);
		for (const child of nodes) {
			child.parent = parent;
			attach(parent, child);
		}
		if (anchor) reorder(parent, nodes[nodes.length - 1]);
		syncText(parent);
		scheduleLayout();
	},
	remove(node) {
		const parent = node.parent;
		if (!parent) return;
		parent.children.splice(parent.children.indexOf(node), 1);
		node.parent = null;
		if (node.type === 'element') {
			if (node.twFx && node.item.layer) {
				node.item.layer.effect = null;
				node.item.layer.enabled = false;
				node.twFx = null;
				node.twFxSpec = '';
			}
			if (node.twAnims) {
				for (const anim of node.twAnims.values()) {
					anim.stop();
				}
			}
			if (node.twCleanupResize) {
				node.twCleanupResize();
				node.twCleanupResize = null;
			}
			node.item.parent = holder();
		}
		syncText(parent);
		scheduleLayout();
	},
	addEventListener(element, type, handler) {
		const signalName = signals[type] ?? type;
		let target = element.item;
		let signal = target[signalName];
		if (typeof signal?.connect !== 'function' && POINTER_SIGNALS.has(type)) {
			if (!element.mouseArea) {
				element.mouseArea = Qt.createQmlObject(
					'import QtQuick\nMouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor }',
					element.item,
					'svelte-qml:mouse'
				);
				element.mouseArea.pressedChanged.connect(() => {
					if (element.twOnPressChange) element.twOnPressChange();
				});
			}
			target = element.mouseArea;
			signal = target[signalName];
		}
		if (typeof signal?.connect !== 'function') {
			throw new Error(`svelte-qml: ${element.name} has no signal for '${type}'`);
		}
		signal.connect(handler);
		element.listeners.set(handler, signal);
	},
	removeEventListener(element, type, handler) {
		element.listeners.get(handler)?.disconnect(handler);
		element.listeners.delete(handler);
	}
});
