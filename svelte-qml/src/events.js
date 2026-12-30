// DOM-faithful capture + bubble event dispatcher, pointer capture, and
// window-level listeners for the QML custom renderer (Phase 1B §2).

export const QT_KEYS = {
	16777216: 'Escape',
	16777217: 'Tab',
	16777218: 'Tab', // Backtab (Shift+Tab)
	16777219: 'Backspace',
	16777220: 'Enter',
	16777221: 'Enter',
	16777223: 'Delete',
	16777232: 'Home',
	16777233: 'End',
	16777234: 'ArrowLeft',
	16777235: 'ArrowUp',
	16777236: 'ArrowRight',
	16777237: 'ArrowDown',
	16777238: 'PageUp',
	16777239: 'PageDown',
	32: ' ',
	44: ',',
	46: '.',
	47: '/',
	91: '[',
	93: ']'
};

const NON_BUBBLING = new Set(['pointerenter', 'pointerleave', 'focus', 'blur', 'mouseenter', 'mouseleave']);

let stageItem = null;
let activeNode = null;
let activeCaptureNode = null;
const windowKeyDownListeners = new Set();
const windowPointerDownListeners = new Set();
let keysFollowFocus = false;

/** While src/keys.js follows the focus, it alone dispatches key events. */
export function setKeysFollowFocus(on) {
	keysFollowFocus = on;
}

export function setEventStage(stage) {
	stageItem = stage;
}

export function getEventStage() {
	return stageItem;
}

export function getActiveNode() {
	return activeNode;
}

export function setActiveNode(node) {
	activeNode = node ?? null;
}

export function setPointerCapture(node) {
	activeCaptureNode = node ?? null;
}

export function releasePointerCapture(node) {
	if (!node || activeCaptureNode === node) {
		activeCaptureNode = null;
	}
}

export function getPointerCaptureNode() {
	return activeCaptureNode;
}

export function clearEventState() {
	activeNode = null;
	activeCaptureNode = null;
	windowKeyDownListeners.clear();
	windowPointerDownListeners.clear();
	stageItem = null;
}

export function onWindowKeyDown(fn, opts) {
	const entry = { fn, capture: Boolean(opts?.capture ?? opts === true) };
	windowKeyDownListeners.add(entry);
	return () => windowKeyDownListeners.delete(entry);
}

export function onWindowPointerDown(fn, opts) {
	const entry = { fn, capture: Boolean(opts?.capture ?? opts === true) };
	windowPointerDownListeners.add(entry);
	return () => windowPointerDownListeners.delete(entry);
}

const CHORD = 0x04000000 | 0x08000000 | 0x10000000; // Ctrl, Alt, Meta (Qt modifier bits)

export function normalizeQtKey(code, text, modifiers = 0) {
	if (code in QT_KEYS) return QT_KEYS[code];
	const chord = (modifiers & CHORD) !== 0;
	// macOS Option turns letters into symbols in `text` (Option+X sends "≈").
	// Chords name the key by its code, so shortcuts still match the letter.
	if (code >= 65 && code <= 90) {
		const letter = String.fromCharCode(code + 32);
		if (text && text.length > 0 && (!chord || /^[a-zA-Z]$/.test(text))) return text;
		return letter;
	}
	if (code >= 48 && code <= 57) {
		const digit = String.fromCharCode(code);
		if (text && text.length > 0 && (!chord || /^[0-9]$/.test(text))) return text;
		return digit;
	}
	if (text && text.length > 0) return text;
	return '';
}

export function normalizeQtButton(qtButton) {
	if (qtButton === 1) return 0; // Qt.LeftButton
	if (qtButton === 4) return 1; // Qt.MiddleButton
	if (qtButton === 2) return 2; // Qt.RightButton
	return 0;
}

export function createSyntheticEvent(type, target, init = {}) {
	const ev = {
		type,
		target,
		currentTarget: target,
		key: init.key,
		code: init.code,
		clientX: init.clientX,
		clientY: init.clientY,
		x: init.x,
		y: init.y,
		button: init.button,
		buttons: init.buttons,
		shiftKey: Boolean(init.shiftKey),
		ctrlKey: Boolean(init.ctrlKey),
		altKey: Boolean(init.altKey),
		metaKey: Boolean(init.metaKey),
		defaultPrevented: false,
		cancelBubble: false,
		preventDefault() {
			this.defaultPrevented = true;
		},
		stopPropagation() {
			this.cancelBubble = true;
		}
	};
	return ev;
}

function listenerBuckets(node, type, capture) {
	if (!node?.eventMap) return null;
	const entry = node.eventMap.get(type);
	if (!entry) return null;
	return capture ? entry.capture : entry.bubble;
}

export function addNodeListener(node, rawType, handler) {
	let type = rawType;
	let capture = false;
	if (type.endsWith('capture') && type.length > 7) {
		type = type.slice(0, -7);
		capture = true;
	}
	if (!node.eventMap) node.eventMap = new Map();
	let entry = node.eventMap.get(type);
	if (!entry) {
		entry = { capture: new Set(), bubble: new Set() };
		node.eventMap.set(type, entry);
	}
	(capture ? entry.capture : entry.bubble).add(handler);
	return { type, capture };
}

export function removeNodeListener(node, rawType, handler) {
	if (!node?.eventMap) return;
	let type = rawType;
	let capture = false;
	if (type.endsWith('capture') && type.length > 7) {
		type = type.slice(0, -7);
		capture = true;
	}
	const entry = node.eventMap.get(type);
	if (!entry) return;
	(capture ? entry.capture : entry.bubble).delete(handler);
}

/**
 * Dispatch a SyntheticEvent through the JS node tree with DOM-faithful
 * capture (root -> target) and bubble (target -> root) phases.
 *
 * Also notifies window-level keydown / pointerdown listeners and respects
 * active pointer capture for pointermove / pointerup.
 */
export function dispatchEvent(targetNode, type, init = {}, qtEvent = null) {
	// The renderer also listens for keys on every element with a key listener,
	// and Qt passes a key from one of those to the next. They must not repeat it.
	if (keysFollowFocus && (type === 'keydown' || type === 'keyup')) return createSyntheticEvent(type, targetNode, init);
	return dispatch(targetNode, type, init, qtEvent);
}

/** Dispatch a key to the focused element. Only for src/keys.js. */
export function dispatchKeyEvent(targetNode, type, init) {
	return dispatch(targetNode, type, init, null);
}

function dispatch(targetNode, type, init, qtEvent) {
	// Redirect pointermove / pointerup to captured node when capture is active.
	let effectiveTarget = targetNode;
	if ((type === 'pointermove' || type === 'pointerup') && activeCaptureNode) {
		effectiveTarget = activeCaptureNode;
	}

	const ev = createSyntheticEvent(type, effectiveTarget, init);

	// Build ancestor path: [root, ..., effectiveTarget]
	const path = [];
	let cur = effectiveTarget;
	while (cur) {
		path.push(cur);
		cur = cur.parent;
	}
	path.reverse();

	const bubbles = !NON_BUBBLING.has(type);

	// Window capture listeners first (for keydown / pointerdown)
	const winSet = type === 'keydown' ? windowKeyDownListeners : type === 'pointerdown' ? windowPointerDownListeners : null;
	if (winSet) {
		for (const entry of [...winSet]) {
			if (!entry.capture) continue;
			ev.currentTarget = null;
			entry.fn(ev);
			if (ev.cancelBubble) break;
		}
	}

	// Capture phase: root -> target
	if (!ev.cancelBubble && bubbles) {
		for (let i = 0; i < path.length; i++) {
			const node = path[i];
			const set = listenerBuckets(node, type, true);
			if (set && set.size > 0) {
				ev.currentTarget = node;
				for (const fn of [...set]) {
					fn(ev);
				}
			}
			if (ev.cancelBubble) break;
		}
	}

	// Target + bubble phase: target -> root (or target only for non-bubbling)
	if (!ev.cancelBubble) {
		const startIdx = path.length - 1;
		const endIdx = bubbles ? 0 : startIdx;
		for (let i = startIdx; i >= endIdx; i--) {
			const node = path[i];
			const set = listenerBuckets(node, type, false);
			if (set && set.size > 0) {
				ev.currentTarget = node;
				for (const fn of [...set]) {
					fn(ev);
				}
			}
			if (ev.cancelBubble) break;
		}
	}

	// Window bubble listeners (if propagation not stopped)
	if (!ev.cancelBubble && winSet) {
		for (const entry of [...winSet]) {
			if (entry.capture) continue;
			ev.currentTarget = null;
			entry.fn(ev);
			if (ev.cancelBubble) break;
		}
	}

	// Auto-release pointer capture on pointerup
	if (type === 'pointerup' && activeCaptureNode) {
		activeCaptureNode = null;
	}

	if (qtEvent && typeof qtEvent === 'object' && 'accepted' in qtEvent) {
		qtEvent.accepted = Boolean(ev.defaultPrevented || ev.cancelBubble);
	}

	return ev;
}

export function mapPointToStage(item, localX, localY) {
	if (stageItem && item && typeof item.mapToItem === 'function') {
		try {
			const pt = item.mapToItem(stageItem, localX, localY);
			return { clientX: pt.x, clientY: pt.y };
		} catch {}
	}
	return { clientX: localX ?? 0, clientY: localY ?? 0 };
}
