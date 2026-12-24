// Web DOM custom renderer for the same semantic primitives (<box>, <text>,
// <button>, <divider>, <image>) so one Svelte codebase targets both QML and Web.
import { createRenderer } from 'svelte/renderer';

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

export default createRenderer({
	createFragment() {
		return document.createDocumentFragment();
	},
	createElement(name) {
		const tag = TAG_MAP[name] ?? name;
		const el = SVG_TAGS.has(tag)
			? document.createElementNS('http://www.w3.org/2000/svg', tag)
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
			if (element.namespaceURI === 'http://www.w3.org/2000/svg') element.setAttribute('class', cls);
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
		if (value == null || value === false) {
			element.removeAttribute(name);
		} else {
			element.setAttribute(name, value === true ? '' : String(value));
		}
	},
	removeAttribute(element, name) {
		if (name === 'class') {
			if (element.namespaceURI === 'http://www.w3.org/2000/svg') element.removeAttribute('class');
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

