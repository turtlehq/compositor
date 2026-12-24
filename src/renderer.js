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
	if (name === 'box' || name === 'button' || name === 'divider' || name === 'view' || name === 'input' || name === 'textarea') return 'Rectangle';
	if (name === 'image') return 'Image';
	if (name === 'text') return 'Text';
	return name.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase());
}

const TRANSPARENT_RECT_TAGS = new Set(['box', 'button', 'view', 'input', 'textarea']);
const POINTER_SIGNALS = new Set(['click', 'press', 'release', 'doubleclick']);

const QT_KEYS = {
	16777216: 'Escape',
	16777217: 'Tab',
	16777219: 'Backspace',
	16777220: 'Enter',
	16777221: 'Enter',
	16777234: 'ArrowLeft',
	16777235: 'ArrowUp',
	16777236: 'ArrowRight',
	16777237: 'ArrowDown'
};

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

// The item a node's children are parented to: an element's scrollView contentItem
// (when overflow scrolling is active), its own item, or the host item of a fragment.
function itemOf(node) {
	if (!node) return null;
	if (node.scrollView) return node.scrollView.contentItem;
	return node.item ?? null;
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
		const el = { type: 'element', name, item, attributes: {}, listeners: new Map(), children: [], parent: null };
		if (name === 'input') {
			el.textInput = Qt.createQmlObject(
				`import QtQuick
				TextInput {
					signal keyEvent(int key, string text, int modifiers)
					anchors.fill: parent
					verticalAlignment: TextInput.AlignVCenter
					clip: true
					selectByMouse: true
					color: "#f4f4f5"
					selectionColor: "#3b82f6"
					selectedTextColor: "#ffffff"
					font.pixelSize: 14
					Keys.onPressed: (ev) => { keyEvent(ev.key, ev.text, ev.modifiers) }
				}`,
				item,
				'svelte-qml:input'
			);
			el.placeholderItem = Qt.createQmlObject(
				`import QtQuick
				Text {
					anchors.fill: parent
					verticalAlignment: Text.AlignVCenter
					elide: Text.ElideRight
					color: "#71717a"
					font.pixelSize: 14
				}`,
				item,
				'svelte-qml:placeholder'
			);
			el.textInput.textChanged.connect(() => {
				el.placeholderItem.visible = el.textInput.text.length === 0;
			});
		} else if (name === 'textarea') {
			el.textInput = Qt.createQmlObject(
				`import QtQuick
				TextEdit {
					signal keyEvent(int key, string text, int modifiers)
					anchors.fill: parent
					wrapMode: TextEdit.Wrap
					clip: true
					selectByMouse: true
					color: "#f4f4f5"
					selectionColor: "#3b82f6"
					selectedTextColor: "#ffffff"
					font.pixelSize: 14
					Keys.onPressed: (ev) => { keyEvent(ev.key, ev.text, ev.modifiers) }
				}`,
				item,
				'svelte-qml:textarea'
			);
			el.placeholderItem = Qt.createQmlObject(
				`import QtQuick
				Text {
					anchors.fill: parent
					verticalAlignment: Text.AlignTop
					wrapMode: Text.Wrap
					color: "#71717a"
					font.pixelSize: 14
				}`,
				item,
				'svelte-qml:textarea-placeholder'
			);
			el.textInput.textChanged.connect(() => {
				el.placeholderItem.visible = el.textInput.text.length === 0;
			});
		}
		return el;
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
		if (name === 'disabled') {
			element.disabled = Boolean(value);
			element.item.enabled = !element.disabled;
			if (element.textInput) element.textInput.readOnly = element.disabled;
			applyClasses(element, assign);
			return;
		}
		if (element.name === 'input' || element.name === 'textarea') {
			if (name === 'value') {
				const next = value == null ? '' : String(value);
				if (element.textInput.text !== next) {
					element._settingValue = true;
					element.textInput.text = next;
					element._settingValue = false;
				}
				element.placeholderItem.visible = element.textInput.text.length === 0;
				return;
			}
			if (name === 'placeholder') {
				element.placeholderItem.text = value == null ? '' : String(value);
				return;
			}
			if (name === 'type' && element.name === 'input') {
				element.textInput.echoMode = value === 'password' ? 2 : 0;
				return;
			}
		}
		const prop = element.name === 'image' && name === 'src' ? 'source' : name;
		if (value === 'parent' && !element.item.parent) return;
		assign(element, prop, value);
		scheduleLayout();
	},
	removeAttribute(element, name) {
		delete element.attributes[name];
		if (name === 'class') {
			applyClasses(element, assign);
			return;
		}
		if (name === 'disabled') {
			element.disabled = false;
			element.item.enabled = true;
			if (element.textInput) element.textInput.readOnly = false;
			applyClasses(element, assign);
			return;
		}
		if (element.name === 'input' || element.name === 'textarea') {
			if (name === 'value') {
				element._settingValue = true;
				element.textInput.text = '';
				element._settingValue = false;
				return;
			}
			if (name === 'placeholder') { element.placeholderItem.text = ''; return; }
			if (name === 'type' && element.name === 'input') { element.textInput.echoMode = 0; return; }
		}
		scheduleLayout();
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
			if (node.twKeyframes) {
				node.twKeyframes.stop();
				node.twKeyframes.destroy();
				node.twKeyframes = null;
				node.twKeyframeName = '';
			}
			if (node.twCleanupResize) {
				node.twCleanupResize();
				node.twCleanupResize = null;
			}
			if (node.twCleanupTheme) {
				node.twCleanupTheme();
				node.twCleanupTheme = null;
			}
			node.item.parent = holder();
		}
		syncText(parent);
		scheduleLayout();
	},
	addEventListener(element, type, handler) {
		if ((element.name === 'input' || element.name === 'textarea') && element.textInput) {
			if (type === 'input') {
				const sig = element.textInput.textEdited ?? element.textInput.textChanged;
				const fn = () => {
					if (element._settingValue) return;
					handler({ target: { value: element.textInput.text } });
				};
				sig.connect(fn);
				element.listeners.set(handler, { signal: sig, fn });
				return;
			}
			if (type === 'keydown') {
				const fn = (code, text, modifiers) => {
					const key = QT_KEYS[code] ?? text ?? '';
					handler({ key, shiftKey: Boolean(modifiers & 0x02000000), ctrlKey: Boolean(modifiers & 0x04000000), metaKey: Boolean(modifiers & 0x08000000), target: { value: element.textInput.text } });
				};
				element.textInput.keyEvent.connect(fn);
				element.listeners.set(handler, { signal: element.textInput.keyEvent, fn });
				return;
			}
			if (type === 'focus' || type === 'blur') {
				const want = type === 'focus';
				const fn = () => {
					if (element.textInput.activeFocus === want) {
						handler({ target: { value: element.textInput.text } });
					}
				};
				element.textInput.activeFocusChanged.connect(fn);
				element.listeners.set(handler, { signal: element.textInput.activeFocusChanged, fn });
				return;
			}
		}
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
				if (element.twCursor !== undefined) {
					element.mouseArea.cursorShape = element.twCursor;
				}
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
		element.listeners.set(handler, { signal, fn: handler });
	},
	removeEventListener(element, type, handler) {
		const entry = element.listeners.get(handler);
		if (entry) entry.signal.disconnect(entry.fn);
		element.listeners.delete(handler);
	}
});
