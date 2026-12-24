// Web DOM custom renderer for the same semantic primitives (<box>, <text>,
// <button>, <divider>, <image>, <scroll>, <portal>, <icon>) so one Svelte
// codebase targets both QML and Web.
import { createRenderer } from 'svelte/renderer';
import { getAdapter } from './registry.js';
import { getOverlay } from './overlay.js';
import { resolveIcon } from './icons/registry.js';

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
	divider: 'hr',
	image: 'img'
};

const SVG_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g']);
const SVG_NS = 'http://www.w3.org/2000/svg';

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
	// Mark as icon for setAttribute dispatch
	svg._sqIcon = true;
	return svg;
}

function updateIconPaths(svg, iconName, iconPack) {
	const paths = resolveIcon(iconName, iconPack);
	if (!paths) return;
	// Clear existing path children
	while (svg.firstChild) svg.removeChild(svg.firstChild);
	const pathData = Array.isArray(paths) ? paths : [paths];
	for (const d of pathData) {
		const p = document.createElementNS(SVG_NS, 'path');
		p.setAttribute('d', d);
		svg.appendChild(p);
	}
}

export default createRenderer({
	createFragment() {
		return document.createDocumentFragment();
	},
	createElement(name) {
		// ── Registry dispatch (Layer 1+ elements) ──────────────────
		const adapter = getAdapter(name, 'web');
		if (adapter) return adapter();

		// ── <scroll> — overflow container ─────────────────────────
		if (name === 'scroll') {
			const el = document.createElement('div');
			el.style.overflow = 'auto';
			el.style.position = 'relative';
			return el;
		}

		// ── <portal> — root overlay mount ─────────────────────────
		if (name === 'portal') {
			const el = document.createElement('div');
			el.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
			el._sqPortal = true;
			return el;
		}

		// ── <icon> — inline SVG, currentColor ─────────────────────
		if (name === 'icon') {
			return createIconSvg();
		}

		// ── Default Layer 0 elements ──────────────────────────────
		const tag = TAG_MAP[name] ?? name;
		const el = SVG_TAGS.has(tag)
			? document.createElementNS(SVG_NS, tag)
			: document.createElement(tag);
		if (name === 'button') {
			el.setAttribute('type', 'button');
			el.style.cursor = 'pointer';
		} else if (name === 'divider') {
			el.className = 'w-full border-0 h-px bg-zinc-800';
		} else if (name === 'text') {
			el.style.display = 'inline-block';
		}
		return el;
	},
	createText(data) {
		return document.createTextNode(data);
	},
	createComment(data) {
		return document.createComment(data);
	},
	getNodeType(node) {
		if (node.nodeType === 1) return 'element';
		if (node.nodeType === 3) return 'text';
		if (node.nodeType === 8) return 'comment';
		return 'fragment';
	},
	getText(node) {
		return node.nodeValue ?? '';
	},
	setText(node, text) {
		node.nodeValue = text;
	},
	getAttribute(element, name) {
		return element.getAttribute(name);
	},
	setAttribute(element, name, value) {
		if (name === 'class') {
			const cls = flattenClass(value);
			if (element.namespaceURI === SVG_NS) element.setAttribute('class', cls);
			else element.className = cls;
			return;
		}
		if (name === 'value' && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA')) {
			const next = value == null ? '' : String(value);
			if (element.value !== next) element.value = next;
			return;
		}
		if (name === 'disabled') {
			element.disabled = Boolean(value);
			if (value) element.setAttribute('disabled', '');
			else element.removeAttribute('disabled');
			return;
		}
		if (name === 'x' && typeof value === 'number') {
			element.style.left = `${value}px`;
			return;
		}
		if (name === 'y' && typeof value === 'number') {
			element.style.top = `${value}px`;
			return;
		}
		if (name === 'width' && typeof value === 'number') {
			element.style.width = `${value}px`;
			return;
		}
		if (name === 'height' && typeof value === 'number') {
			element.style.height = `${value}px`;
			return;
		}
		if (name === 'objectName') {
			element.setAttribute('data-name', String(value));
			return;
		}
		// ── <icon> attributes ─────────────────────────────────────
		if (element._sqIcon) {
			if (name === 'name' || name === 'pack') {
				const iconName = name === 'name' ? value : element.getAttribute('data-icon-name');
				const iconPack = name === 'pack' ? value : (element.getAttribute('data-icon-pack') || undefined);
				if (name === 'name') element.setAttribute('data-icon-name', value);
				if (name === 'pack') element.setAttribute('data-icon-pack', value);
				if (iconName) updateIconPaths(element, iconName, iconPack);
				return;
			}
		}
		if (value == null || value === false) {
			element.removeAttribute(name);
		} else {
			element.setAttribute(name, value === true ? '' : String(value));
		}
	},
	removeAttribute(element, name) {
		if (name === 'class') {
			if (element.namespaceURI === SVG_NS) element.removeAttribute('class');
			else element.className = '';
		}
		else if (name === 'disabled') { element.disabled = false; element.removeAttribute('disabled'); }
		else if (name === 'value' && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA')) { element.value = ''; }
		else element.removeAttribute(name);
	},
	hasAttribute(element, name) {
		return element.hasAttribute(name);
	},
	getFirstChild(node) {
		return node.firstChild;
	},
	getLastChild(node) {
		return node.lastChild;
	},
	getNextSibling(node) {
		return node.nextSibling;
	},
	getParent(node) {
		return node.parentNode;
	},
	insert(parent, node, anchor) {
		// Portal nodes mount to the overlay root, not their logical parent.
		if (node._sqPortal) {
			const overlay = getOverlay();
			if (overlay) {
				overlay.appendChild(node);
				return;
			}
		}
		// Children directly inside a <portal> receive pointer events unless opted out.
		if (parent._sqPortal && node.nodeType === 1 && !node.style.pointerEvents) {
			node.style.pointerEvents = 'auto';
		}
		parent.insertBefore(node, anchor ?? null);
	},
	remove(node) {
		node.parentNode?.removeChild(node);
	},
	addEventListener(element, type, handler) {
		element.addEventListener(type, handler);
	},
	removeEventListener(element, type, handler) {
		element.removeEventListener(type, handler);
	}
});
