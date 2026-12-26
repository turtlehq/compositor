// Keyboard events, sent from the focused element up, as in the DOM.
//
// Qt gives a key to the focused item first, and that item may use it up before
// anything around it sees it: Tab moves the focus, a text field types. So this
// listens on the focused item itself, ahead of what it would do, and moves
// along with the focus. Each key is dispatched once, here, and an event that
// was not cancelled then has its default effect.
import { dispatchEvent, dispatchKeyEvent, normalizeQtKey, setActiveNode, setKeysFollowFocus } from './events.js';
import { holder } from './qt.js';

const SHIFT = 0x02000000;
const CTRL = 0x04000000;
const ALT = 0x08000000;
const META = 0x10000000;
const BACKTAB = 16777218;

/** Follow the focus inside `stage`, for the tree under `root`. Returns a function that stops it. */
export function followFocus(root, stage) {
	const listener = Qt.createQmlObject(
		`import QtQuick
		Item {
			id: listener
			// Something in the app has to have the focus for the app to get keys.
			focus: true
			readonly property Item focused: Window.activeFocusItem
			signal keyDown(int key, string text, int modifiers, var event)
			signal keyUp(int key, string text, int modifiers, var event)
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
			function hear(item) { item.Keys.forwardTo = others(item).concat([listener]) }
			function leave(item) { if (item) item.Keys.forwardTo = others(item) }
		}`,
		stage,
		'svelte-qml:keys'
	);

	let stopped = false;
	let heard = null; // the item it listens on, if that is not itself
	let target = root; // the element that has the focus, or the root
	let held = null; // the button that Space is held down on

	const isAttached = (node) => {
		while (node && node !== root) node = node.parent;
		return node === root;
	};

	/** The innermost element that `item` is, or is part of. */
	function elementOf(item) {
		const around = [];
		for (let at = item; at && at !== stage; at = at.parent) around.push(at);
		let found = null;
		let depth = around.length;
		const visit = (node) => {
			if (node.type === 'element') {
				const at = around.indexOf(node.item);
				if (at >= 0 && at < depth) {
					found = node;
					depth = at;
				}
			}
			for (const child of node.children ?? []) visit(child);
		};
		visit(root);
		return found;
	}

	function isInside(item, around) {
		while (item && item !== around) item = item.parent;
		return item === around;
	}

	function follow() {
		const item = listener.focused;
		if (item === heard) return;
		if (heard) listener.leave(heard);
		heard = null;
		held = null;

		if (item === listener) {
			target = root;
			setActiveNode(null);
		} else if (item && isInside(item, stage)) {
			heard = item;
			listener.hear(item);
			target = elementOf(item) ?? root;
			setActiveNode(target === root ? null : target);
		} else if (item && isInside(item, holder())) {
			// Qt can keep focus on an item we parked off-stage; pull it back to the listener.
			if (heard) listener.leave(heard);
			heard = null;
			target = root;
			setActiveNode(null);
			listener.forceActiveFocus();
		} else if (item && !isInside(stage, item)) {
			// Something in the window that is not part of this app.
			target = root;
			setActiveNode(null);
		} else if (target !== root) {
			// Either the window lost the focus and will give it back, or the
			// element is gone. Then keys go to the root, as to a page's body.
			const last = target;
			Promise.resolve().then(() => {
				if (stopped || heard || target !== last) return;
				const focused = listener.focused;
				if (focused && !isInside(focused, stage)) {
					if (isInside(focused, holder())) listener.forceActiveFocus();
					return;
				}
				if (isAttached(last) && last.item.visible && last.item.enabled) return;
				listener.forceActiveFocus();
			});
		}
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
		const key = normalizeQtKey(code, text);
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
		// Accepting it here keeps the focused item from acting on it.
		event.accepted = sent.defaultPrevented || pressButton(type, key, modifiers);
	}

	listener.keyDown.connect((code, text, modifiers, event) => onKey('keydown', code, text, modifiers, event));
	listener.keyUp.connect((code, text, modifiers, event) => onKey('keyup', code, text, modifiers, event));
	listener.focusedChanged.connect(follow);
	setKeysFollowFocus(true);
	follow();

	return () => {
		stopped = true;
		setKeysFollowFocus(false);
		if (heard) listener.leave(heard);
		listener.destroy();
	};
}
