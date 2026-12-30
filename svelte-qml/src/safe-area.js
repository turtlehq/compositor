// The parts of the app's area that something covers: the notch, rounded
// corners, the home bar, a phone's keyboard, a Mac window's buttons. Classes
// such as `pt-safe` leave room for them, named as in tailwindcss-safe-area.
import { parseSpacing } from './spacing.js';

const ALL = ['top', 'right', 'bottom', 'left'];
const SIDES = { '': ALL, x: ['left', 'right'], y: ['top', 'bottom'], t: ['top'], r: ['right'], b: ['bottom'], l: ['left'] };
const SAFE = /^(-?)(?:([pm])([xytrbl]?)|inset(?:-([xy]))?|(top|right|bottom|left))-safe(?:-(or|offset)-(.+))?$/;

/**
 * What a class such as `-mx-safe-or-4` asks for, or null if it isn't one.
 * `kind` is 'padding', 'margin' or '' for a position.
 */
export function parseSafeClass(token) {
	if (!token.includes('safe')) return null;
	const m = SAFE.exec(token);
	if (!m) return null;
	const [, neg, box, boxSide, axis, side, mode = '', raw] = m;
	const extra = raw === undefined ? 0 : parseSpacing(raw);
	if (extra === null || (neg && box === 'p')) return null;
	return {
		kind: box ? { p: 'padding', m: 'margin' }[box] : '',
		sides: side ? [side] : SIDES[(box ? boxSide : axis) ?? ''],
		sign: neg ? -1 : 1,
		mode,
		extra
	};
}

let insets = { top: 0, right: 0, bottom: 0, left: 0 };
const listeners = new Set();

export function onSafeAreaChange(fn) {
	listeners.add(fn);
	return () => listeners.delete(fn);
}

/** The pixels a parsed class leaves on one side, in Qt. */
export function safeSpace({ sign, mode, extra }, side) {
	const inset = insets[side];
	return sign * (mode === 'or' ? Math.max(inset, extra) : inset + extra);
}

// Qt measures the safe area from the item's own edges, so a window that already
// keeps the stage clear reports nothing here. Its `SafeArea` leaves out the
// keyboard. Only iOS needs that: elsewhere the window itself shrinks.
const PROBE = `import QtQuick
Item {
	anchors.fill: parent
	z: -1000
	readonly property real keyboard: Qt.platform.os === "ios" && Qt.inputMethod.visible
		? Qt.inputMethod.keyboardRectangle.height - (Window.height - mapToItem(null, 0, height).y) : 0
	readonly property var insets: ({
		top: SafeArea.margins.top,
		right: SafeArea.margins.right,
		bottom: Math.max(SafeArea.margins.bottom, keyboard),
		left: SafeArea.margins.left
	})
}`;

/** Follow the safe area of the item the app is drawn in. */
export function watchSafeArea(stage) {
	const probe = Qt.createQmlObject(PROBE, stage, 'svelte-qml:safe-area');
	const read = () => {
		const now = probe.insets;
		if (ALL.every((side) => now[side] === insets[side])) return;
		insets = { top: now.top, right: now.right, bottom: now.bottom, left: now.left };
		for (const fn of [...listeners]) fn();
	};
	read();
	probe.insetsChanged.connect(read);
	return () => {
		probe.insetsChanged.disconnect(read);
		probe.destroy();
	};
}

/** The same classes for a browser, as Tailwind classes on CSS's own values. */
export function toWebClasses(classes) {
	if (!classes.includes('safe')) return classes;
	return classes.replace(/\S+/g, (token) => {
		const at = token.lastIndexOf(':') + 1;
		const safe = parseSafeClass(token.slice(at));
		if (!safe) return token;
		const { kind, sides, sign, mode, extra } = safe;
		return sides
			.map((side) => {
				const inset = `env(safe-area-inset-${side})`;
				const space = mode === 'or' ? `max(${inset},${extra}px)` : extra ? `calc(${inset}_+_${extra}px)` : inset;
				const name = kind ? kind[0] + side[0] : side;
				return `${token.slice(0, at)}${name}-[${sign < 0 ? `calc(${space}_*_-1)` : space}]`;
			})
			.join(' ');
	});
}
