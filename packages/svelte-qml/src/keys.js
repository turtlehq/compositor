// Keyboard events, sent from the focused element up, as in the DOM.
//
// Qt gives a key to the focused item first, and that item may use it up before
// anything around it sees it: Tab moves the focus, a text field types. So this
// listens on the focused item itself, ahead of what it would do, and moves
// along with the focus. Each key is dispatched once, here, and an event that
// was not cancelled then has its default effect.
import { dispatchEvent, dispatchKeyEvent, normalizeQtKey, onWindowPointerDown, setActiveNode, setKeysFollowFocus } from './events.js';
import { giveFocus, glassHost, parentOf } from './glass.js';
import { focus, getFocusableDescendants, scrollIntoView } from './platform.js';
import { holder } from './qt.js';
import { clearSelection, copySelection } from './selection.js';

const SHIFT = 0x02000000;
const CTRL = 0x04000000;
const ALT = 0x08000000;
const META = 0x10000000;
const BACKTAB = 16777218;
const NO_OUTLINE = /(^|\s)(focus(-visible)?:)?outline-none(\s|$)/;

let keyLast = false;
/** Whether a key was used last, and not the pointer. */
export const keyWasLast = () => keyLast;

/** Follow the focus inside `stage`, for the tree under `root`. Returns a function that stops it. */
export function followFocus(root, stage) {
	const listener = Qt.createQmlObject(
		`import QtQuick
		Item {
			id: listener
			// Something in the app has to have the focus for the app to get keys.
			focus: true
			// Set below where the app can have more than one window.
			property Item focused: Window.activeFocusItem
			signal keyDown(int key, string text, int modifiers, var event)
			signal keyUp(int key, string text, int modifiers, var event)
			function isCopy(event) { return event.matches(StandardKey.Copy) }
			Keys.onPressed: (event) => { event.accepted = false; keyDown(event.key, event.text, event.modifiers, event) }
			Keys.onReleased: (event) => { event.accepted = false; keyUp(event.key, event.text, event.modifiers, event) }

			function others(item) {
				const list = []
				for (let i = 0; i < item.Keys.forwardTo.length; i++) {
					const other = item.Keys.forwardTo[i]
					if (other && other !== listener) list.push(other)
				}
				return list
			}
			function hear(item) {
				// After a remount, Window.activeFocusItem can be this listener under a
				// wrapper that is not === listener. Forwarding keys to ourselves stores a
				// dangling target and the next key crashes in QQuickKeysAttached.
				if (!item || item === listener || typeof item.keyDown === "function") return
				item.Keys.forwardTo = others(item).concat([listener])
			}
			// An item on glass can be gone before this hears that it lost the focus.
			function leave(item) { if (item && item.Keys) item.Keys.forwardTo = others(item) }
		}`,
		stage,
		'svelte-qml:keys'
	);
	const host = glassHost();
	// Connected by hand: a Qt.binding made in a module doesn't see the change.
	const readFocus = () => (listener.focused = host.focusedItem);
	if (host) {
		readFocus();
		host.focusedItemChanged.connect(readFocus);
	}

	// What :focus-visible is in a browser. It sits in the focused item, so it
	// moves and scrolls with it, and goes inside where the item would cut it off.
	const ring = Qt.createQmlObject(
		`import QtQuick
		Rectangle {
			property Item target
			readonly property int gap: target && !target.clip && !target.layer.enabled ? 3 : 0
			objectName: "focus-ring"
			parent: target
			visible: target !== null
			anchors.fill: parent
			anchors.margins: -gap
			z: 1000000
			radius: target && target.radius ? target.radius + gap : gap
			color: "transparent"
			border.color: "#60a5fa"
			border.width: 2
		}`,
		listener,
		'svelte-qml:focus-ring'
	);

	let stopped = false;
	let heard = null; // the item it listens on, if that is not itself
	let target = root; // the element that has the focus, or the root
	let held = null; // the button that Space is held down on
	let byKeyboard = false; // whether a key was used last, and not the pointer

	const isAttached = (node) => {
		while (node && node !== root) node = node.parent;
		return node === root;
	};

	/** Every element, in document order. */
	function elements() {
		const list = [];
		const visit = (node) => {
			if (node.type === 'element') list.push(node);
			for (const child of node.children ?? []) visit(child);
		};
		visit(root);
		return list;
	}

	/** The innermost element that `item` is, or is part of. */
	function elementOf(item) {
		const around = [];
		for (let at = item; at && at !== stage; at = parentOf(at)) around.push(at);
		let found = null;
		let depth = around.length;
		for (const node of elements()) {
			const at = around.indexOf(node.item);
			if (at >= 0 && at < depth) {
				found = node;
				depth = at;
			}
		}
		return found;
	}

	function isInside(item, around) {
		while (item && item !== around) item = parentOf(item);
		return item === around;
	}

	/** Whether the item is the host's: not in the app, around it, or parked by it. */
	const isForeign = (item) => !isInside(item, stage) && !isInside(stage, item) && !isInside(item, holder());

	function showRing() {
		const shown = byKeyboard && target !== root && !target.textInput && !NO_OUTLINE.test(target.attributes.class ?? '');
		ring.target = shown ? target.item : null;
	}

	const isKeysListener = (item) => item && (item === listener || typeof item.keyDown === "function");

	function follow() {
		const item = listener.focused;
		if (item === heard) return;
		if (heard) listener.leave(heard);
		heard = null;
		held = null;

		if (isKeysListener(item)) {
			target = root;
			setActiveNode(null);
		} else if (item && isInside(item, stage)) {
			heard = item;
			listener.hear(item);
			target = elementOf(item) ?? root;
			setActiveNode(target === root ? null : target);
		} else if (item && isForeign(item)) {
			target = root;
			setActiveNode(null);
		} else if (target !== root) {
			// The window lost the focus and will give it back, or the element is
			// parked for a moment while its siblings are put in order, or it is
			// gone. Only then keys go to the root, as to a page's body.
			const last = target;
			Promise.resolve().then(() => {
				if (stopped || heard || target !== last) return;
				if (listener.focused && isForeign(listener.focused)) return;
				if (isAttached(last) && last.item.visible && last.item.enabled) return;
				giveFocus(listener);
			});
		}
		showRing();
	}

	/** The next place for Tab outside the app, if there is one before Qt comes round to it again. */
	function nextInHost(back) {
		const seen = [];
		let item = listener.focused;
		// Qt only goes round the window that has the focus, so start from the page.
		for (let at = item; at; at = parentOf(at)) if (!at.parent && parentOf(at)) item = parentOf(at);
		while (item && !seen.includes(item)) {
			seen.push(item);
			item = item.nextItemInFocusChain(!back);
			if (item && isForeign(item)) return item;
		}
		return null;
	}

	/** What Tab does by itself. Returns whether it did anything. */
	function moveFocus(back) {
		const stops = new Set(getFocusableDescendants(root));
		const order = elements();
		if (back) order.reverse();
		const next = order.slice(order.indexOf(target) + 1).find((node) => stops.has(node));
		const outside = next ? null : nextInHost(back);
		if (outside) {
			giveFocus(outside, back ? Qt.BacktabFocusReason : Qt.TabFocusReason);
			return true;
		}
		const node = next ?? order.find((node) => stops.has(node));
		if (!node) return false;
		focus(node);
		scrollIntoView(node);
		return true;
	}

	/** What a button does with a key by itself. Returns whether it did anything. */
	function pressButton(type, key, modifiers) {
		if (target.name !== 'button' || target.disabled || modifiers & (CTRL | ALT | META)) return false;
		const click = () => dispatchEvent(target, 'click', { button: 0, buttons: 0, shiftKey: Boolean(modifiers & SHIFT) });
		if (type === 'keydown' && key === 'Enter') {
			click();
			return true;
		}
		if (key !== ' ') return false;
		if (type === 'keydown') {
			held = target;
			return true;
		}
		if (held !== target) return false;
		held = null;
		click();
		return true;
	}

	function onKey(type, code, text, modifiers, event) {
		// Qt reports a held key as let go and pressed again; the DOM only as pressed.
		if (type === 'keyup' && event.isAutoRepeat) return;
		const key = normalizeQtKey(code, text, modifiers);
		// Shift and the like have no name here, and do not count, as in a browser.
		if (type === 'keydown' && key) byKeyboard = keyLast = true;
		const field = target.textInput;
		if (field) target.value = field.text;
		const sent = dispatchKeyEvent(target, type, {
			key,
			code: key,
			value: field?.text,
			shiftKey: Boolean(modifiers & SHIFT) || code === BACKTAB,
			ctrlKey: Boolean(modifiers & CTRL),
			altKey: Boolean(modifiers & ALT),
			metaKey: Boolean(modifiers & META)
		});
		// A field with a selection of its own copies that.
		const copied = () =>
			type === 'keydown' && listener.isCopy(event) && !field?.selectedText && copySelection();
		if (type === 'keydown' && key === 'Escape' && !sent.defaultPrevented) clearSelection();
		// Accepting it here keeps the focused item from acting on it.
		event.accepted =
			sent.defaultPrevented ||
			copied() ||
			pressButton(type, key, modifiers) ||
			(type === 'keydown' && key === 'Tab' && !(modifiers & (CTRL | ALT | META)) && moveFocus(sent.shiftKey));
		showRing();
	}

	listener.keyDown.connect((code, text, modifiers, event) => onKey('keydown', code, text, modifiers, event));
	listener.keyUp.connect((code, text, modifiers, event) => onKey('keyup', code, text, modifiers, event));
	listener.focusedChanged.connect(follow);
	const stopPointer = onWindowPointerDown(() => {
		byKeyboard = keyLast = false;
		showRing();
	}, { capture: true });
	setKeysFollowFocus(true);
	// After a hot reload, teardown clears Window.activeFocusItem to null so no stale
	// QML pointer survives. Re-claim active focus on the new listener when nothing else
	// holds focus so window keyboard shortcuts keep working immediately after reload.
	if (!listener.focused) giveFocus(listener);
	follow();

	return () => {
		stopped = true;
		host?.focusedItemChanged.disconnect(readFocus);
		setKeysFollowFocus(false);
		stopPointer();
		if (heard) listener.leave(heard);
		// Let go of the focus before the items go: a destroyed item left as
		// Window.activeFocusItem is a stale QML pointer for the next mount to read.
		if (listener.focused && !isKeysListener(listener.focused)) listener.focused.focus = false;
		listener.focus = false;
		listener.destroy();
	};
}
