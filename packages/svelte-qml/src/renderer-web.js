// Web DOM custom renderer for the same semantic primitives (<box>, <text>,
// <button>, <divider>, <image>, <scroll>, <portal>, <icon>) so one Svelte
// codebase targets both QML and Web.
import { createRenderer } from 'svelte/renderer';
import { getAdapter } from './registry.js';
import { getOverlay } from './overlay.js';
import { toWebClasses } from './web-classes.js';
import { resolveIcon } from './icons/registry.js';
import { toDom } from './runs.js';
import { noGlassOnWeb } from './no-glass.js';

const TAG_MAP = {
	box: 'div',
	view: 'div',
	rectangle: 'div',
	column: 'div',
	row: 'div',
	text: 'span',
	button: 'button',
	input: 'input',
	textarea: 'textarea',
	label: 'label',
	divider: 'hr',
	image: 'img'
};

const SVG_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g']);
const SVG_NS = 'http://www.w3.org/2000/svg';

let parkRoot = null;

function getPark() {
	if (parkRoot) return parkRoot;
	if (typeof document === 'undefined') return null;
	parkRoot = document.createElement('div');
	parkRoot.setAttribute('data-sq-park', '');
	parkRoot.style.display = 'none';
	document.body.appendChild(parkRoot);
	return parkRoot;
}

function applyStyleDeclarations(el, text) {
	const next = new Map();
	if (text) {
		const probe = document.createElement('div');
		probe.style.cssText = text;
		for (let i = 0; i < probe.style.length; i++) {
			const prop = probe.style[i];
			next.set(prop, probe.style.getPropertyValue(prop));
		}
	}
	for (const prop of el._sqStyleProps ?? []) {
		if (!next.has(prop)) el.style.removeProperty(prop);
	}
	for (const [prop, value] of next) el.style.setProperty(prop, value);
	el._sqStyleProps = [...next.keys()];
}

function flattenClass(value) {
	if (!value) return '';
	if (typeof value === 'string') return value;
	if (Array.isArray(value)) return value.map(flattenClass).filter(Boolean).join(' ');
	if (typeof value === 'object') {
		return Object.entries(value)
			.filter(([, v]) => Boolean(v))
			.map(([k]) => k)
			.join(' ');
	}
	return String(value);
}

function createIconSvg() {
	const svg = document.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('xmlns', SVG_NS);
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '2');
	svg.setAttribute('stroke-linecap', 'round');
	svg.setAttribute('stroke-linejoin', 'round');
	svg.style.display = 'inline-block';
	svg._sqIcon = true;
	return svg;
}

function updateIconPaths(svg, iconName, iconPack) {
	const paths = resolveIcon(iconName, iconPack);
	if (!paths) return;
	while (svg.firstChild) svg.removeChild(svg.firstChild);
	const pathData = Array.isArray(paths) ? paths : [paths];
	for (const d of pathData) {
		const p = document.createElementNS(SVG_NS, 'path');
		p.setAttribute('d', d);
		svg.appendChild(p);
	}
}

function domHost(parent) {
	if (!parent || parent.type === 'fragment') return null;
	if (parent.type === 'element') return parent.item;
	return null;
}

// The DOM node that follows `node` in `host`. Comments, portals and siblings that
// are not attached yet have no place there.
function nextDom(parent, node, host) {
	const siblings = parent.children;
	for (let i = siblings.indexOf(node) + 1; i < siblings.length; i++) {
		const dom = siblings[i].item ?? siblings[i].dom;
		if (dom?.parentNode === host) return dom;
	}
	return null;
}

function place(host, dom, next) {
	if (next) host.insertBefore(dom, next);
	else host.appendChild(dom);
}

function attach(parent, node) {
	if (node.type === 'element' && node.isPortal) {
		const overlay = getOverlay();
		if (overlay) overlay.appendChild(node.item);
		return;
	}
	const host = domHost(parent);
	if (!host) return;
	if (node.type === 'text') {
		place(host, node.dom, nextDom(parent, node, host));
		return;
	}
	if (node.type === 'element') {
		if (parent.type === 'element' && parent.isPortal) {
			node.item._sqPortalPointer = true;
			if (!node.item.style.pointerEvents) node.item.style.pointerEvents = 'auto';
		}
		place(host, node.item, nextDom(parent, node, host));
	}
}

function detach(node) {
	const parent = node.parent;
	if (!parent) return;
	const idx = parent.children.indexOf(node);
	if (idx >= 0) parent.children.splice(idx, 1);
	node.parent = null;
	if (node.type === 'element') {
		const park = getPark();
		if (park) park.appendChild(node.item);
		else node.item.remove?.();
	} else if (node.type === 'text' && node.dom.parentNode) {
		node.dom.parentNode.removeChild(node.dom);
	}
}

function teardown(node) {
	if (node.type !== 'element') return;
	for (const child of [...node.children]) removeNode(child);
	node.item.remove?.();
}

function removeNode(node) {
	if (!node.parent) return;
	detach(node);
	teardown(node);
}

function makeElement(name, item) {
	const el = {
		type: 'element',
		name,
		item,
		attributes: {},
		children: [],
		parent: null
	};
	if (name === 'portal') {
		el.isPortal = true;
		item.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
	}
	return el;
}

// Native scrollbars drawn to match the QML target's overlay bars
// (scroll-view.js): a 6px rounded thumb, 3px in from the edge, zinc-700,
// lighter on hover and while dragging. `scrollbar-none` hides them.
const GLASS_CSS = ':where(.glass):not(a):not(b) { background-color: color-mix(in srgb, var(--color-popover) 70%, transparent); border: 1px solid var(--color-border); -webkit-backdrop-filter: blur(24px) saturate(1.8); backdrop-filter: blur(24px) saturate(1.8); }';

const DEFAULT_CSS = `
/* :not(a) outranks Tailwind's own hr rule, but no class. */
/* The :not()s outrank Tailwind's resets, but no class. */
${noGlassOnWeb() ? '' : GLASS_CSS}
hr:not(a) { width: 100%; height: 1px; border: 0; background-color: var(--color-border); }
*::-webkit-scrollbar { width: 12px; height: 12px; background: transparent; }
*::-webkit-scrollbar-track, *::-webkit-scrollbar-corner { background: transparent; }
*::-webkit-scrollbar-thumb { background-color: #3f3f46; border: 3px solid transparent; border-radius: 9999px; background-clip: content-box; min-height: 24px; min-width: 24px; }
*::-webkit-scrollbar-thumb:hover { background-color: #71717a; }
*::-webkit-scrollbar-thumb:active { background-color: #a1a1aa; }
@supports not selector(::-webkit-scrollbar) { * { scrollbar-width: thin; scrollbar-color: #3f3f46 transparent; } }
.scrollbar-none, .scrollbar-hide { scrollbar-width: none; }
.scrollbar-none::-webkit-scrollbar, .scrollbar-hide::-webkit-scrollbar { display: none; }
`;

let scrollbarStyleInstalled = false;
function installScrollbarStyle() {
	if (scrollbarStyleInstalled || typeof document === 'undefined' || !document.head) return;
	scrollbarStyleInstalled = true;
	const style = document.createElement('style');
	style.setAttribute?.('data-svelte-qml', 'defaults');
	style.textContent = DEFAULT_CSS;
	document.head.appendChild(style);
}
// Every overflow-*-auto element scrolls natively too, not only <scroll>.
installScrollbarStyle();

const webRenderer = createRenderer({
	createFragment() {
		return { type: 'fragment', children: [], parent: null };
	},
	createElement(name) {
		const adapter = getAdapter(name, 'web');
		if (adapter) return makeElement(name, adapter());

		if (name === 'scroll') {
			const item = document.createElement('div');
			item.style.overflow = 'auto';
			item.style.position = 'relative';
			return makeElement(name, item);
		}

		if (name === 'portal') {
			return makeElement(name, document.createElement('div'));
		}

		if (name === 'icon') {
			return makeElement('icon', createIconSvg());
		}

		const tag = TAG_MAP[name] ?? name;
		const item = SVG_TAGS.has(tag)
			? document.createElementNS(SVG_NS, tag)
			: document.createElement(tag);
		if (name === 'button') {
			item.setAttribute('type', 'button');
			item.style.cursor = 'pointer';
		} else if (name === 'text') {
			item.style.display = 'inline-block';
		}
		return makeElement(name, item);
	},
	createText(data) {
		const dom = document.createTextNode(data);
		return { type: 'text', data, dom, parent: null };
	},
	createComment(data) {
		return { type: 'comment', data, parent: null };
	},
	getNodeType(node) {
		return node.type;
	},
	getText(node) {
		return node.data ?? '';
	},
	setText(node, text) {
		node.data = text;
		if (node.dom) node.dom.nodeValue = text;
	},
	getAttribute(element, name) {
		return element.item.getAttribute(name);
	},
	setAttribute(element, name, value) {
		const el = element.item;
		if (name === 'class') {
			const cls = toWebClasses(flattenClass(value));
			if (el.namespaceURI === SVG_NS) el.setAttribute('class', cls);
			else el.className = cls;
			// Portal children default to pointer-events:auto in attach(); honor Tailwind
			// pointer-events-* so toast viewport shells stay click-through. Restore the
			// base value when the class goes away (e.g. an inactive tab becomes active
			// again, re-enabling its close button).
			if (/\bpointer-events-none\b/.test(cls)) {
				el.style.pointerEvents = 'none';
				el._sqPointerFromClass = true;
			} else if (/\bpointer-events-auto\b/.test(cls)) {
				el.style.pointerEvents = 'auto';
				el._sqPointerFromClass = true;
			} else if (el._sqPointerFromClass) {
				el._sqPointerFromClass = false;
				el.style.pointerEvents = el._sqPortalPointer ? 'auto' : '';
			}
			return;
		}
		if (name === 'runs' && element.name === 'text') {
			el.replaceChildren(...toDom(value ?? []));
			return;
		}
		if (name === 'value' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
			const next = value == null ? '' : String(value);
			if (el.value !== next) el.value = next;
			return;
		}
		if (name === 'disabled') {
			el.disabled = Boolean(value);
			if (value) el.setAttribute('disabled', '');
			else el.removeAttribute('disabled');
			return;
		}
		if (name === 'x' && typeof value === 'number') {
			el.style.left = `${value}px`;
			return;
		}
		if (name === 'y' && typeof value === 'number') {
			el.style.top = `${value}px`;
			return;
		}
		if (name === 'width' && typeof value === 'number') {
			el.style.width = `${value}px`;
			return;
		}
		if (name === 'order') {
			el.style.order = value ?? '';
			return;
		}
		if (name === 'height' && typeof value === 'number') {
			el.style.height = `${value}px`;
			return;
		}
		// Layout props (x/y/width/height/order) live on el.style too. A `style:`
		// directive arrives as a full style attribute, so apply its declarations
		// individually instead of overwriting the inline geometry.
		if (name === 'style') {
			applyStyleDeclarations(el, value == null ? '' : String(value));
			return;
		}
		if (name === 'objectName') {
			el.setAttribute('data-name', String(value));
			return;
		}
		if (el._sqIcon) {
			if (name === 'name' || name === 'pack') {
				const iconName = name === 'name' ? value : el.getAttribute('data-icon-name');
				const iconPack = name === 'pack' ? value : (el.getAttribute('data-icon-pack') || undefined);
				if (name === 'name') el.setAttribute('data-icon-name', value);
				if (name === 'pack') el.setAttribute('data-icon-pack', value);
				if (iconName) updateIconPaths(el, iconName, iconPack);
				return;
			}
		}
		// These say true or false in words, and false is not the same as missing.
		if (typeof value === 'boolean' && name.startsWith('aria-')) {
			el.setAttribute(name, String(value));
		} else if (value == null || value === false) {
			el.removeAttribute(name);
		} else {
			el.setAttribute(name, value === true ? '' : String(value));
		}
	},
	removeAttribute(element, name) {
		const el = element.item;
		if (name === 'class') {
			if (el.namespaceURI === SVG_NS) el.removeAttribute('class');
			else el.className = '';
		} else if (name === 'disabled') {
			el.disabled = false;
			el.removeAttribute('disabled');
		} else if (name === 'value' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
			el.value = '';
		} else if (name === 'order') {
			el.style.order = '';
		} else if (name === 'style') {
			applyStyleDeclarations(el, '');
		} else el.removeAttribute(name);
	},
	hasAttribute(element, name) {
		return element.item.hasAttribute(name);
	},
	getFirstChild(node) {
		return node.children[0] ?? null;
	},
	getLastChild(node) {
		return node.children[node.children.length - 1] ?? null;
	},
	getNextSibling(node) {
		const siblings = node.parent?.children ?? [];
		const i = siblings.indexOf(node);
		return i >= 0 ? siblings[i + 1] ?? null : null;
	},
	getParent(node) {
		return node.parent;
	},
	insert(parent, node, anchor) {
		const nodes = node.type === 'fragment' ? node.children.splice(0) : [node];
		for (const child of nodes) {
			if (child.parent) detach(child);
		}
		const index = anchor ? parent.children.indexOf(anchor) : parent.children.length;
		parent.children.splice(index, 0, ...nodes);
		for (const child of nodes) {
			child.parent = parent;
			attach(parent, child);
		}
	},
	remove(node) {
		removeNode(node);
	},
	addEventListener(element, type, handler, options) {
		element.item.addEventListener(type, handler, options);
	},
	removeEventListener(element, type, handler, options) {
		element.item.removeEventListener(type, handler, options);
	}
});

export default webRenderer;
export { setOverlay, clearOverlay, getOverlay } from './overlay.js';