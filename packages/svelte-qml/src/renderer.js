// A Svelte custom renderer whose elements are Qt Quick items.
//
// Svelte works on a tree of four node kinds (fragment, element, text,
// comment). This file keeps that tree as plain objects and mirrors only the
// elements into QML: each element owns one item, created from a cached
// Component of the same type name. Text nodes become the `text` property of
// their parent item; comments are anchors Svelte needs and are never drawn.
import { createRenderer } from 'svelte/renderer';
import { holder } from './qt.js';
import {
	applyClasses,
	applyDeferredClasses,
	bindElementHoverToMouseArea,
	ensureScrollView,
	applyDataAttribute,
	updateContent
} from './tw.js';
import { releaseScrollView } from './scroll-view.js';
import { bodyOf, releaseGlass } from './glass.js';
import { registerPortal, scheduleLayout, unregisterPortal } from './layout.js';
import { getAdapter } from './registry.js';
import { getOverlay } from './overlay.js';
import { resolveIcon } from './icons/registry.js';
import { dropFromSelection } from './selection.js';
import { getThemeToken } from './css-vars.js';
import { opens, plainText, toQtText } from './runs.js';
import { onThemeChange } from './theme/theme.js';
import { mayPassthroughToQmlItem, shouldWarnStoredOnlyAttrs } from './renderer-qml-passthrough.js';
import {
	addNodeListener,
	dispatchEvent,
	getActiveNode,
	mapPointToStage,
	normalizeQtButton,
	normalizeQtKey,
	releasePointerCapture,
	removeNodeListener,
	setActiveNode
} from './events.js';
import {
	applyA11yAttribute,
	attachKeysForwarder,
	getA11yBridge,
	isA11yAttribute,
	nameLabelled,
	notifyIdLabelSourceChanged,
	registerElementId,
	registerLabelFor,
	ROLE_MAP,
	unregisterA11yElement
} from './a11y.js';

const components = new Map();

// Svelte reads a capitalized tag as a Svelte component, so QML types are
// written in kebab case (`<mouse-area>`) and named back here.
// Semantic primitives (`<box>`, `<button>`, `<divider>`, `<image>`, `<text>`)
// map to Qt Quick items so the same Svelte source targets both QML and Web.
function qmlType(name) {
	if (name === 'box' || name === 'label' || name === 'button' || name === 'divider' || name === 'view' || name === 'input' || name === 'textarea' || name === 'svg' || name === 'scroll') return 'Rectangle';
	if (name === 'image') return 'Image';
	if (name === 'text') return 'Text';
	return name.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase());
}

const TRANSPARENT_RECT_TAGS = new Set(['box', 'label', 'button', 'view', 'input', 'textarea', 'svg', 'scroll']);
/** In a text field: says when a press begins and ends, without taking it. */
const PRESSES = `
					signal pressTold(bool down, real x, real y)
					PointHandler {
						acceptedButtons: Qt.LeftButton
						onActiveChanged: pressTold(active, point.position.x, point.position.y)
					}`;

const POINTER_EVENTS = new Set([
	'click', 'dblclick', 'doubleclick', 'contextmenu',
	'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'press', 'release'
]);
const HOVER_EVENTS = new Set(['pointerenter', 'pointerleave', 'mouseenter', 'mouseleave']);
const KEY_EVENTS = new Set(['keydown', 'keyup']);
const FOCUS_EVENTS = new Set(['focus', 'blur']);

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
	return node.glass ? node.glass.content : (node.item ?? null);
}

// Formatted texts take their link and code colors from the theme.
const formatted = new Set();
let stopTheme = null;
// Portals stack in mount order: a Select opened inside a Dialog must paint above it.
let portalZ = 0;

function drawRuns(element) {
	const { item } = element;
	const { html, rich } = toQtText(element.runs, {
		link: getThemeToken('--color-blue'),
		codeBack: getThemeToken('--color-muted'),
		color: (name) => getThemeToken(`--color-${name}`),
		size: item.font.pixelSize
	});
	item.linkColor = getThemeToken('--color-blue');
	const format = rich ? 1 : 4; // Text.RichText, Text.StyledText
	const changed = item.textFormat !== format;
	if (changed) item.textFormat = format;
	item.text = html;
	return changed;
}

function setRuns(element, runs) {
	const { item } = element;
	element.runs = runs ?? [];
	if (!formatted.has(element)) {
		formatted.add(element);
		stopTheme ??= onThemeChange(() => formatted.forEach(drawRuns));
		item.linkActivated.connect((href) => {
			if (opens(href)) Qt.openUrlExternally(href);
		});
		Qt.createQmlObject(
			'import QtQuick\nHoverHandler { enabled: parent.hoveredLink !== ""; cursorShape: Qt.PointingHandCursor }',
			item,
			'svelte-qml:link'
		);
	}
	// The two formats need different room for the line height.
	if (drawRuns(element)) applyClasses(element, assign);
	nameText(element, plainText(element.runs));
	scheduleLayout(element);
}

function forgetRuns(element) {
	if (!formatted.delete(element) || formatted.size > 0) return;
	stopTheme();
	stopTheme = null;
}

function syncText(element) {
	if (element.type !== 'element' || element.runs || !('text' in element.item)) return;
	let text = '';
	for (const child of element.children) if (child.type === 'text') text += child.data;
	element.item.text = text;
	nameText(element, text);
}

function nameText(element, text) {
	if (!element.a11y?.name && !element.attributes?.['aria-labelledby']) autoA11yName(element, text);
	// What it is inside may be what names something: a dialog's title, a <label>.
	for (let at = element; at; at = at.parent) {
		if (at.a11y?.domId) notifyIdLabelSourceChanged(at.a11y.domId);
		if (at._labelFor) nameLabelled(at);
	}
}

function autoA11yName(element, text) {
	const b = getA11yBridge();
	if (!b || !element.item || !text) return;
	b.setName(element.item, text);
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

function syncSvgPaths(svgEl) {
	if (!svgEl.shapeItem) return;
	const paths = [];
	for (const child of svgEl.children) {
		if (child.type === 'element' && child.name === 'path' && child.item) {
			paths.push(child.item);
		}
	}
	svgEl.shapeItem.data = paths;
}

function attach(parent, node) {
	if (node.type === 'element' && node.name === 'path') {
		if (parent?.name === 'svg') syncSvgPaths(parent);
		return;
	}
	// Portal elements mount to the root overlay, not their logical parent.
	if (node.type === 'element' && node.isPortal) {
		const overlay = getOverlay();
		if (overlay) {
			node.item.parent = overlay;
			node.item.x = 0;
			node.item.y = 0;
			node.item.width = Qt.binding(() => overlay.width);
			node.item.height = Qt.binding(() => overlay.height);
			node.item.z = ++portalZ;
			applyDeferred(node);
		}
		registerPortal(node);
		return;
	}
	const host = itemOf(parent);
	if (node.type === 'element' && host) {
		node.item.parent = host;
		applyDeferred(node);
	}
}

// Take a node out of its parent but keep it alive. Svelte builds each template
// in a fragment and then moves it into place, and a static class is parsed only
// once, at creation, so a move must not run teardown().
function detach(node) {
	const parent = node.parent;
	parent.children.splice(parent.children.indexOf(node), 1);
	node.parent = null;
	if (node.type === 'element') {
		if (node.isPortal) unregisterPortal(node);
		releasePointerCapture(node);
		if (getActiveNode() === node) setActiveNode(null);
		if (node.name === 'path') {
			if (parent?.name === 'svg') {
				syncSvgPaths(parent);
				scheduleLayout(parent);
			}
			return;
		}
		node.item.parent = holder();
	}
	syncText(parent);
	scheduleLayout(parent);
}

// Stop everything a destroyed subtree still runs. Svelte removes only the top
// node, and removed items stay parked, so descendants must be stopped here too.
function teardown(node) {
	if (node.type !== 'element') return;
	// SVG ShapePaths are owned by their Shape (shapeItem.data); destroying the
	// ShapePath first leaves a dangling pointer in Shape.data -> SIGSEGV.
	if (node.name === 'path' && node.parent?.name === 'svg') return;
	unregisterA11yElement(node);
	if (node.twFx && node.item.layer) {
		node.item.layer.effect = null;
		node.item.layer.enabled = false;
		node.twFx = null;
		node.twFxSpec = '';
	}
	if (node.twAnims) {
		for (const anim of node.twAnims.values()) anim.stop();
	}
	if (node.twKeyframes) {
		node.twKeyframes.stop();
		node.twKeyframes.destroy();
		node.twKeyframes = null;
		node.twKeyframeName = '';
	}
	for (const key of ['twCleanupResize', 'twCleanupTheme', 'twCleanupDpr', 'twCleanupSafe']) {
		if (node[key]) {
			node[key]();
			node[key] = null;
		}
	}
	if (node.isPortal) unregisterPortal(node); // detach() only sees the top node.
	if (node.name === 'text') {
		dropFromSelection(node);
		forgetRuns(node);
	}
	if (node.scrollView) releaseScrollView(node.scrollView);
	for (const child of node.children) teardown(child);
	releaseGlass(node);
	if (node.item) {
		// ShapePath (<path>) is a QObject, not a QQuickItem: no `visible`.
		if ('visible' in node.item) node.item.visible = false;
		node.item.destroy();
	}
}

export default createRenderer({
	createFragment() {
		return { type: 'fragment', children: [], parent: null, item: null };
	},
	createElement(name) {
		// ── Registry dispatch (Layer 1+ elements) ──────────────────────
		const adapter = getAdapter(name, 'qml');
		if (adapter) {
			const item = adapter(holder());
			if (!item) throw new Error(`svelte-qml: registered adapter for '${name}' returned null`);
			return { type: 'element', name, item, attributes: {}, listeners: new Map(), children: [], parent: null };
		}

		// ── <portal> — root overlay mount ─────────────────────────────
		if (name === 'portal') {
			const item = component('rectangle').createObject(holder());
			item.color = 'transparent';
			const el = { type: 'element', name, item, isPortal: true, attributes: {}, listeners: new Map(), children: [], parent: null };
			return el;
		}

		// ── <icon> — Shape + PathSvg, Lucide default ──────────────────
		if (name === 'icon') {
			const item = component('rectangle').createObject(holder());
			item.color = 'transparent';
			const shapeItem = Qt.createQmlObject(
				`import QtQuick
				import QtQuick.Shapes
				Shape {
					id: root
					property real vbW: 24
					property real vbH: 24
					anchors.fill: parent
					preferredRendererType: Shape.CurveRenderer
					antialiasing: true
					transform: Scale {
						xScale: root.width / Math.max(1, root.vbW)
						yScale: root.height / Math.max(1, root.vbH)
					}
				}`,
				item,
				'svelte-qml:icon-shape'
			);
			const pathItem = Qt.createQmlObject(
				`import QtQuick
				import QtQuick.Shapes
				ShapePath {
					property alias svgPath: ps.path
					fillColor: "transparent"
					strokeColor: "transparent"
					strokeWidth: 2
					capStyle: ShapePath.RoundCap
					joinStyle: ShapePath.RoundJoin
					PathSvg { id: ps; path: "" }
				}`,
				holder(),
				'svelte-qml:icon-path'
			);
			shapeItem.data = [pathItem];
			const el = { type: 'element', name, item, shapeItem, iconPath: pathItem, attributes: {}, listeners: new Map(), children: [], parent: null };
			applyClasses(el, assign); // The default color.
			return el;
		}

		// ── <path> (SVG child) ────────────────────────────────────────
		if (name === 'path') {
			const sp = Qt.createQmlObject(
				`import QtQuick
				import QtQuick.Shapes
				ShapePath {
					property alias svgPath: ps.path
					fillColor: "transparent"
					strokeColor: "transparent"
					strokeWidth: 0
					PathSvg { id: ps; path: "" }
				}`,
				holder(),
				'svelte-qml:path'
			);
			return { type: 'element', name, item: sp, attributes: {}, listeners: new Map(), children: [], parent: null };
		}

		// ── Default Layer 0 elements ──────────────────────────────────
		const item = component(name).createObject(holder());
		if (!item) throw new Error(`svelte-qml: could not create ${name}`);
		if (TRANSPARENT_RECT_TAGS.has(name)) {
			item.color = 'transparent';
			// Qt defaults to 1, which shows as soon as only a color is set
			// (`border-l-4 border-emerald-400`). CSS defaults to 0.
			item.border.width = 0;
		} else if (name === 'text') {
			item.wrapMode = 1; // Text.WordWrap, like CSS; Qt defaults to NoWrap
			item.textFormat = 0; // Text.PlainText. Qt would draw `<b>` in a text as bold.
		} else if (name === 'divider') {
			item.height = 1;
		}
		const el = { type: 'element', name, item, attributes: {}, listeners: new Map(), children: [], parent: null };
		if (name === 'scroll') {
			// A Flickable cannot draw a background or border, so <scroll> is a
			// Rectangle with a Flickable inside, like a box with overflow-auto.
			el.layout = { scrollX: true, scrollY: true };
			ensureScrollView(el);
		} else if (name === 'svg') {
			el.shapeItem = Qt.createQmlObject(
				`import QtQuick
				import QtQuick.Shapes
				Shape {
					id: root
					property real vbW: 24
					property real vbH: 24
					anchors.fill: parent
					preferredRendererType: Shape.CurveRenderer
					antialiasing: true
					transform: Scale {
						xScale: root.width / Math.max(1, root.vbW)
						yScale: root.height / Math.max(1, root.vbH)
					}
				}`,
				item,
				'svelte-qml:svg'
			);
		} else if (name === 'input') {
			el.textInput = Qt.createQmlObject(
				`import QtQuick
				TextInput {
					signal keyEvent(int key, string text, int modifiers)
					anchors.fill: parent
					verticalAlignment: TextInput.AlignVCenter
					clip: true
					selectByMouse: true
					activeFocusOnPress: true
					font.pixelSize: 14
					Keys.onPressed: (ev) => { keyEvent(ev.key, ev.text, ev.modifiers) }
					${PRESSES}
					HoverHandler { cursorShape: parent.readOnly ? Qt.ArrowCursor : Qt.IBeamCursor }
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
					activeFocusOnPress: true
					font.pixelSize: 14
					Keys.onPressed: (ev) => { keyEvent(ev.key, ev.text, ev.modifiers) }
					${PRESSES}
					HoverHandler { cursorShape: parent.readOnly ? Qt.ArrowCursor : Qt.IBeamCursor }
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
					font.pixelSize: 14
				}`,
				item,
				'svelte-qml:textarea-placeholder'
			);
			el.textInput.textChanged.connect(() => {
				el.placeholderItem.visible = el.textInput.text.length === 0;
			});
		}
		// Auto-set accessibility role for semantic elements
		const autoRole = ROLE_MAP[name];
		if (autoRole != null) {
			const b = getA11yBridge();
			if (b) b.setRole(item, autoRole);
		}
		if (name === 'divider' || el.textInput) applyClasses(el, assign); // The default colors.
		// A text field keeps a press to itself, so nothing else here would hear of it.
		el.textInput?.pressTold?.connect((down, x, y) => {
			const { clientX, clientY } = mapPointToStage(item, x, y);
			dispatchEvent(el, down ? 'pointerdown' : 'pointerup', { x, y, clientX, clientY, button: 0, buttons: down ? 1 : 0 });
		});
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
		scheduleLayout(node);
	},
	getAttribute(element, name) {
		return element.attributes[name] ?? null;
	},
	setAttribute(element, name, value) {
		// Svelte's custom-renderer class path always writes the whole attribute,
		// even when the string is unchanged. Reapplying those classes is wasted
		// parsing, QML writes, and layout invalidation every frame.
		if (name === 'class' && element.attributes.class === value) return;
		const previous = element.attributes[name];
		element.attributes[name] = value;
		if (name === 'class') {
			applyClasses(element, assign);
			if (element.runs) drawRuns(element); // The size of code follows the text's.
			return;
		}
		if (name === 'style') return;
		if (name === 'order') {
			scheduleLayout(element);
			return;
		}
		if (name === 'runs' && element.name === 'text') {
			setRuns(element, value);
			return;
		}
		if (name === 'id') {
			registerElementId(element, value);
			return;
		}
		if (name === 'for') {
			registerLabelFor(element, value);
			return;
		}
		if (name === 'tabindex') {
			const idx = Number(value);
			if ('activeFocusOnTab' in element.item) {
				element.item.activeFocusOnTab = Number.isFinite(idx) && idx >= 0;
			}
			if (element.textInput && 'activeFocusOnTab' in element.textInput) {
				element.textInput.activeFocusOnTab = Number.isFinite(idx) && idx >= 0;
			}
			return;
		}
		if (isA11yAttribute(name)) {
			applyA11yAttribute(element, name, value);
			applyClasses(element, assign);
			return;
		}
		if (name.startsWith('data-')) {
			applyDataAttribute(element, assign);
			return;
		}
		if (name === 'disabled') {
			element.disabled = Boolean(value);
			element.item.enabled = !element.disabled;
			if ('activeFocusOnTab' in element.item && element.disabled) {
				element.item.activeFocusOnTab = false;
			}
			if (element.disabled && getActiveNode() === element) {
				const target = element.textInput ?? element.item;
				if ('focus' in target) target.focus = false;
				setActiveNode(null);
			}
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
		// bits-ui spreads `type: 'button'` onto <button>; QML rectangles have no type property.
		if (name === 'type' && element.name === 'button') return;
		// ── <icon> attributes ─────────────────────────────────────
		if (element.name === 'icon') {
			if (name === 'name' || name === 'pack') {
				const iconName = name === 'name' ? value : element.attributes.name;
				const iconPack = name === 'pack' ? value : (element.attributes.pack ?? undefined);
				if (iconName && element.iconPath) {
					const paths = resolveIcon(iconName, iconPack);
					if (paths) {
						element.iconPath.svgPath = Array.isArray(paths) ? paths.join(' ') : paths;
					}
				}
				return;
			}
			// Let class/other attributes fall through to default handling.
		}

		if (element.name === 'svg' && name === 'viewBox') {
			const parts = String(value ?? '').trim().split(/[\s,]+/).map(Number);
			if (parts.length === 4 && parts[2] > 0 && parts[3] > 0 && element.shapeItem) {
				element.shapeItem.vbW = parts[2];
				element.shapeItem.vbH = parts[3];
			}
			return;
		}
		if (element.name === 'path') {
			if (name === 'd') { element.item.svgPath = value == null ? '' : String(value); return; }
			if (name === 'fill') { element.item.fillColor = value === 'none' ? 'transparent' : String(value); return; }
			if (name === 'stroke') { element.item.strokeColor = value === 'none' ? 'transparent' : String(value); return; }
			if (name === 'stroke-width') { element.item.strokeWidth = Number(value) || 0; return; }
			if (name === 'stroke-linecap') {
				const caps = { butt: 0, square: 16, round: 32 }; // Qt.FlatCap=0, SquareCap=16, RoundCap=32
				if (value in caps) element.item.capStyle = caps[value];
				return;
			}
			if (name === 'stroke-linejoin') {
				const joins = { miter: 0, bevel: 64, round: 128 }; // Qt.MiterJoin=0, BevelJoin=64, RoundJoin=128
				if (value in joins) element.item.joinStyle = joins[value];
				return;
			}
		}
		if (!mayPassthroughToQmlItem(element.name, name)) {
			if (shouldWarnStoredOnlyAttrs()) {
				console.warn(`svelte-qml: setAttribute stored-only <${element.name} ${name}>`);
			}
			return;
		}
		const prop = element.name === 'image' && name === 'src' ? 'source' : name;
		if (previous === value) return;
		if (value === 'parent' && !element.item.parent) return;
		assign(element, prop, value);
		scheduleLayout(element);
	},
	removeAttribute(element, name) {
		delete element.attributes[name];
		if (name === 'id') {
			registerElementId(element, null);
			return;
		}
		if (name === 'for') {
			registerLabelFor(element, null);
			return;
		}
		if (name === 'class') {
			applyClasses(element, assign);
			return;
		}
		if (name === 'tabindex') {
			if ('activeFocusOnTab' in element.item) element.item.activeFocusOnTab = false;
			return;
		}
		if (isA11yAttribute(name)) {
			applyA11yAttribute(element, name, null);
			applyClasses(element, assign);
			return;
		}
		if (name.startsWith('data-')) {
			applyDataAttribute(element, assign);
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
		scheduleLayout(element);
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
		for (const child of nodes) if (child.parent) detach(child);
		const index = anchor ? parent.children.indexOf(anchor) : parent.children.length;
		parent.children.splice(index, 0, ...nodes);
		for (const child of nodes) {
			child.parent = parent;
			attach(parent, child);
		}
		if (anchor) reorder(parent, nodes[nodes.length - 1]);
		syncText(parent);
		if (parent.twContent) updateContent({ children: nodes }, assign);
		scheduleLayout(parent);
	},
	remove(node) {
		if (!node.parent) return;
		detach(node);
		teardown(node);
	},
	addEventListener(element, type, handler, options) {
		if ((element.name === 'input' || element.name === 'textarea') && element.textInput && type === 'input') {
			const sig = element.textInput.textEdited ?? element.textInput.textChanged;
			const fn = () => {
				if (element._settingValue) return;
				const target = { value: element.textInput.text };
				handler({ type: 'input', target, currentTarget: target });
			};
			sig.connect(fn);
			element.listeners.set(handler, { signal: sig, fn });
			return;
		}

		const capture = options?.capture ?? false;
		const { type: baseType } = addNodeListener(element, type + (capture ? 'capture' : ''), handler);

		// Pointer events via lazy MouseArea -> DOM-faithful capture/bubble dispatch
		if (POINTER_EVENTS.has(baseType)) {
			if (!element.mouseArea) {
				element.mouseArea = Qt.createQmlObject(
					`import QtQuick
					MouseArea {
						signal pointerDown(var mouse)
						anchors.fill: parent
						// Behind what is inside the element, which gets a press first.
						z: -999
						cursorShape: Qt.PointingHandCursor
						onPressed: (mouse) => pointerDown(mouse)
					}`,
					bodyOf(element),
					'svelte-qml:mouse'
				);
				if (element.twCursor !== undefined) {
					element.mouseArea.cursorShape = element.twCursor;
				}
				// `active:` may have added its own handler already. It would get the press
				// first and keep it, so the click never came.
				element.twTap?.destroy();
				element.twTap = null;
				const ma = element.mouseArea;
				ma.pressedChanged.connect(() => {
					if (element.twOnPressChange) element.twOnPressChange();
				});
				if (element._twHoverOnChange) {
					bindElementHoverToMouseArea(element);
					queueMicrotask(() => element._twHoverOnChange?.());
				}
				const mouseInit = (mouse) => {
					const lx = mouse?.x ?? 0;
					const ly = mouse?.y ?? 0;
					const { clientX, clientY } = mapPointToStage(element.item, lx, ly);
					const mods = mouse?.modifiers ?? 0;
					return {
						x: lx,
						y: ly,
						clientX,
						clientY,
						button: normalizeQtButton(mouse?.button ?? 1),
						buttons: mouse?.buttons ?? 0,
						shiftKey: Boolean(mods & 0x02000000),
						ctrlKey: Boolean(mods & 0x04000000),
						altKey: Boolean(mods & 0x08000000),
						metaKey: Boolean(mods & 0x10000000)
					};
				};
				let twice = false; // whether this press is the second of a double click
				ma.clicked.connect((mouse) => {
					const init = mouseInit(mouse);
					if (mouse && mouse.button === 2) {
						dispatchEvent(element, 'contextmenu', init);
					} else {
						dispatchEvent(element, 'click', init);
					}
				});
				// Qt says this at the second press, and then leaves out that press's click.
				ma.doubleClicked.connect(() => (twice = true));
				ma.pointerDown.connect((mouse) => {
					twice = false;
					const init = mouseInit(mouse);
					dispatchEvent(element, 'pointerdown', init);
					dispatchEvent(element, 'press', init);
				});
				ma.released.connect((mouse) => {
					const init = mouseInit(mouse);
					dispatchEvent(element, 'pointerup', init);
					dispatchEvent(element, 'release', init);
					if (!twice) return;
					twice = false;
					if (!ma.containsMouse) return;
					for (const type of ['click', 'dblclick', 'doubleclick']) dispatchEvent(element, type, init);
				});
				ma.canceled?.connect(() => dispatchEvent(element, 'pointercancel', {}));
				ma.positionChanged.connect((mouse) => {
					const init = mouseInit(mouse);
					dispatchEvent(element, 'pointermove', init);
				});
			}
			if (baseType === 'contextmenu') {
				element.mouseArea.acceptedButtons = 1 | 2; // Qt.LeftButton | Qt.RightButton
			}
			if (baseType === 'pointermove') {
				element.mouseArea.hoverEnabled = true;
			}
			return;
		}

		// Hover enter / leave via lazy HoverHandler (non-bubbling)
		if (HOVER_EVENTS.has(baseType)) {
			if (!element.evHover) {
				element.evHover = Qt.createQmlObject('import QtQuick\nHoverHandler {}', bodyOf(element), 'svelte-qml:ev-hover');
				// Qt tells the item that the pointer came to first, and then the one it left.
				// Browsers do it the other way around, so the news of an arrival waits.
				let told = false;
				element.evHover.hoveredChanged.connect(() => {
					if (element.evHover.hovered) {
						queueMicrotask(() => {
							if (told || !element.item || !element.evHover?.hovered) return;
							told = true;
							dispatchEvent(element, 'pointerenter', {});
						});
					} else if (told) {
						told = false;
						dispatchEvent(element, 'pointerleave', {});
					}
				});
			}
			return;
		}

		// Universal keyboard events (TextInput/TextEdit OR Keys.forwardTo on any element)
		if (KEY_EVENTS.has(baseType)) {
			if (!element.keysBound) {
				element.keysBound = true;
				const fireKey = (evType, code, text, modifiers, qtEv) => {
					const key = normalizeQtKey(code, text, modifiers);
					const init = {
						key,
						code: key,
						shiftKey: Boolean(modifiers & 0x02000000) || code === 16777218,
						ctrlKey: Boolean(modifiers & 0x04000000),
						altKey: Boolean(modifiers & 0x08000000),
						metaKey: Boolean(modifiers & 0x10000000)
					};
					if (element.textInput) {
						init.value = element.textInput.text;
					}
					const ev = dispatchEvent(element, evType, init, qtEv);
					if (element.textInput && ev.target) ev.target.value = element.textInput.text;
				};
				if (element.textInput && typeof element.textInput.keyEvent?.connect === 'function') {
					element.textInput.keyEvent.connect((code, text, mods) => fireKey('keydown', code, text, mods, null));
				} else {
					const kh = Qt.createQmlObject(
						`import QtQuick
						Item {
							signal keyPressed(int key, string text, int modifiers, var ev)
							signal keyReleased(int key, string text, int modifiers, var ev)
							Keys.onPressed: (ev) => { keyPressed(ev.key, ev.text, ev.modifiers, ev) }
							Keys.onReleased: (ev) => { keyReleased(ev.key, ev.text, ev.modifiers, ev) }
						}`,
						element.item,
						'svelte-qml:keys'
					);
					kh.keyPressed.connect((c, t, m, qe) => fireKey('keydown', c, t, m, qe));
					kh.keyReleased.connect((c, t, m, qe) => fireKey('keyup', c, t, m, qe));
					attachKeysForwarder(element.item, kh);
					element.keysItem = kh;
				}
			}
			return;
		}

		// Universal focus / blur events
		if (FOCUS_EVENTS.has(baseType)) {
			if (!element.focusBound) {
				element.focusBound = true;
				const target = element.textInput ?? element.item;
				if (typeof target.activeFocusChanged?.connect === 'function') {
					target.activeFocusChanged.connect(() => {
						if (target.activeFocus) {
							setActiveNode(element);
							dispatchEvent(element, 'focus', {});
						} else {
							if (getActiveNode() === element) setActiveNode(null);
							dispatchEvent(element, 'blur', {});
						}
					});
				}
			}
			return;
		}

		// Direct Qt signal fallback (e.g. custom QML components)
		const signalName = signals[type] ?? type;
		const signal = element.item[signalName];
		if (typeof signal?.connect !== 'function') {
			throw new Error(`svelte-qml: ${element.name} has no signal for '${type}'`);
		}
		signal.connect(handler);
		element.listeners.set(handler, { signal, fn: handler });
	},
	removeEventListener(element, type, handler, options) {
		const capture = options?.capture ?? false;
		removeNodeListener(element, type + (capture ? 'capture' : ''), handler);
		const entry = element.listeners.get(handler);
		if (entry) entry.signal.disconnect(entry.fn);
		element.listeners.delete(handler);
	}
});
