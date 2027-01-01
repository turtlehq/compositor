// Records what the renderer is asked to do. Each element gets a `devtools`
// record; nothing here changes what the renderer does.
let root = null;

let lastClicked = null;

/** The element that got a click since the last call, or null. */
export function takeClicked() {
	const element = lastClicked;
	lastClicked = null;
	return element;
}

/** An item's property by attribute name, such as `x` or `anchors.fill`. */
export const readItem = (item, name) => name.split('.').reduce((at, part) => at?.[part], item);

/** The fragment the app is mounted in, or null before the first mount. */
export const getRoot = () => root;

// Setting an attribute in the same turn as creating the element is part of
// building it, not an update.
let turn = 0;
let turnEnds = false;
function currentTurn() {
	if (!turnEnds) {
		turnEnds = true;
		Promise.resolve().then(() => {
			turn++;
			turnEnds = false;
		});
	}
	return turn;
}

function countUpdate(element, what) {
	const record = element?.devtools;
	if (!record || record.born === currentTurn()) return;
	record.updates[what] = (record.updates[what] ?? 0) + 1;
}

export function track(operations) {
	return {
		...operations,
		createElement(name) {
			const element = operations.createElement(name);
			element.devtools = { born: currentTurn(), updates: {}, events: {}, stale: {} };
			return element;
		},
		setAttribute(element, name, value) {
			countUpdate(element, name);
			if (element.devtools) delete element.devtools.stale[name];
			operations.setAttribute(element, name, value);
		},
		removeAttribute(element, name) {
			countUpdate(element, name);
			const old = element.attributes[name];
			operations.removeAttribute(element, name);
			// The renderer forgets the attribute but can leave the item's property as
			// it was. An anchor's value is an item, not what the attribute said.
			const now = readItem(element.item, name);
			if (element.devtools && now && (now === old || name.startsWith('anchors.'))) element.devtools.stale[name] = now;
		},
		setText(node, text) {
			countUpdate(node.parent, 'text');
			operations.setText(node, text);
		},
		insert(parent, node, anchor) {
			// Only the fragment src/main.js mounts into stands for a real item.
			if (parent.type === 'fragment' && parent.item) root = parent;
			operations.insert(parent, node, anchor);
		},
		addEventListener(element, type, handler, options) {
			const before = element.mouseArea;
			operations.addEventListener(element, type, handler, options);
			if (element.mouseArea && !before) element.mouseArea.clicked.connect(() => (lastClicked = element));
			if (element.devtools) element.devtools.events[type] = (element.devtools.events[type] ?? 0) + 1;
		},
		removeEventListener(element, type, handler, options) {
			operations.removeEventListener(element, type, handler, options);
			const events = element.devtools?.events;
			if (events?.[type] && --events[type] === 0) delete events[type];
		}
	};
}
