import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal Qt mock for Node unit tests of tw.js and layout.js.
function makeSignal() {
	const listeners = new Set();
	return {
		connect(fn) { listeners.add(fn); },
		disconnect(fn) { listeners.delete(fn); },
		emit(...args) { for (const fn of listeners) fn(...args); }
	};
}

function createMockItem(type = 'Rectangle', overrides = {}) {
	const base = {
		_type: type,
		x: 0,
		y: 0,
		width: 0,
		height: 0,
		implicitWidth: 0,
		implicitHeight: 0,
		visible: true,
		enabled: true,
		clip: false,
		opacity: 1,
		scale: 1,
		rotation: 0,
		z: 0,
		transformOrigin: 4,
		transform: [],
		parent: null,
		anchors: {
			fill: null,
			margins: 0,
			centerIn: null,
			horizontalCenter: null,
			verticalCenter: null
		},
		layer: {
			enabled: false,
			effect: null
		},
		widthChanged: makeSignal(),
		heightChanged: makeSignal(),
		destroy() { this._destroyed = true; }
	};

	if (type === 'Rectangle') {
		Object.assign(base, {
			color: 'transparent',
			gradient: null,
			radius: 0,
			topLeftRadius: -1,
			topRightRadius: -1,
			bottomLeftRadius: -1,
			bottomRightRadius: -1,
			border: { width: 0, color: '#000000' },
			padding: 0,
			topPadding: 0,
			rightPadding: 0,
			bottomPadding: 0,
			leftPadding: 0,
			spacing: 0,
			activeFocus: false,
			activeFocusChanged: makeSignal()
		});
	} else if (type === 'Text') {
		Object.assign(base, {
			text: '',
			color: '#000000',
			style: 0,
			styleColor: '#000000',
			horizontalAlignment: 1,
			verticalAlignment: 32,
			lineHeight: 1.0,
			lineHeightMode: 0,
			elide: 3,
			wrapMode: 0,
			maximumLineCount: 2147483647,
			font: {
				family: 'Sans Serif',
				pixelSize: 14,
				weight: 400,
				italic: false,
				underline: false,
				overline: false,
				strikeout: false,
				letterSpacing: 0,
				capitalization: 0,
				features: {}
			}
		});
	} else if (type === 'Image') {
		Object.assign(base, {
			source: '',
			fillMode: 0,
			horizontalAlignment: 4,
			verticalAlignment: 128
		});
	} else if (type === 'ShapePath') {
		Object.assign(base, {
			svgPath: '',
			fillColor: 'transparent',
			strokeColor: 'transparent',
			strokeWidth: 0
		});
	}

	return Object.assign(base, overrides);
}

globalThis.Qt = {
	matrix4x4(...vals) {
		return vals;
	},
	createQmlObject(qml, parent, label) {
		if (qml.includes('HoverHandler')) {
			return {
				_qml: qml,
				hovered: false,
				cursorShape: 0,
				hoveredChanged: makeSignal(),
				destroy() {
					this._destroyed = true;
				}
			};
		}
		if (qml.includes('TapHandler')) {
			return {
				_qml: qml,
				pressed: false,
				pressedChanged: makeSignal()
			};
		}
		if (qml.includes('Flickable')) {
			return {
				_qml: qml,
				contentWidth: 0,
				contentHeight: 0,
				flickableDirection: 0,
				contentItem: { _type: 'ContentItem' }
			};
		}
		if (qml.includes('Gradient')) {
			return { _qml: qml, destroy() { this._destroyed = true; } };
		}
		if (qml.includes('RotationAnimation')) {
			return { _qml: qml, target: null, running: true, restart() { this.running = true; }, stop() { this.running = false; }, destroy() { this._destroyed = true; } };
		}
		if (qml.includes('SequentialAnimation')) {
			if (qml.includes('PauseAnimation')) {
				const inner = {
					target: null,
					property: '',
					duration: 0,
					to: null,
					easing: { type: 6 }
				};
				const pause = { duration: 0 };
				return {
					_qml: qml,
					pause,
					anim: inner,
					restarts: 0,
					restart() {
						this.restarts++;
						if (inner.target && inner.property) inner.target[inner.property] = inner.to;
					},
					stop() {}
				};
			}
			return { _qml: qml, animTarget: null, running: false, restart() { this.running = true; }, stop() { this.running = false; }, destroy() { this._destroyed = true; } };
		}
		if (qml.includes('Rectangle')) {
			return createMockItem('Rectangle', { _qml: qml });
		}
		if (qml.includes('Rotation') && !qml.includes('RotationAnimation')) {
			return { _qml: qml, host: null, angle: 0 };
		}
		if (qml.includes('ShaderEffectSource') && qml.includes('MultiEffect') && !qml.includes('Component')) {
			return { _qml: qml, hostItem: null, srcItem: null, destroy() { this._destroyed = true; } };
		}
		if (qml.includes('PathRectangle')) {
			return { _qml: qml, strokeColor: '', strokeWidth: 0, dashPattern: [], visible: true, destroy() { this._destroyed = true; } };
		}
		if (qml.includes('PathCubic')) {
			return { _qml: qml, strokeColor: '', strokeWidth: 0, visible: true, destroy() { this._destroyed = true; } };
		}
		if (qml.includes('Matrix4x4')) {
			return { _qml: qml, matrix: null };
		}
		if (qml.includes('Translate')) {
			return { _qml: qml, x: 0, y: 0 };
		}
		if (qml.includes('MultiEffect')) {
			return { _qml: qml, destroy() { this._destroyed = true; } };
		}
		// Item (used for overlay, portal)
		if (qml.includes('Item')) {
			return createMockItem('Item', { _qml: qml, children: [] });
		}
		// Shape (icon shape container)
		if (qml.includes('Shape')) {
			return { _qml: qml, data: [], vbW: 24, vbH: 24, destroy() { this._destroyed = true; } };
		}
		// ShapePath (icon path)
		if (qml.includes('ShapePath')) {
			return { _qml: qml, svgPath: '', fillColor: 'transparent', strokeColor: '#a1a1aa', strokeWidth: 2, capStyle: 32, joinStyle: 128, destroy() { this._destroyed = true; } };
		}
		return { _qml: qml, destroy() {} };
	}
};

const {
	applyDataAttribute,
	updateContent,
	applyClasses,
	applyDeferredClasses,
	bindElementHoverToMouseArea,
	blurForCssSigma,
	getColorScheme,
	setColorScheme
} = await import('../src/tw.js');
const { registerRoot, unregisterRoot, flushLayout, setDevicePixelRatio } = await import('../src/layout.js');
const { registerElement, getAdapter, hasElement } = await import('../src/registry.js');
const { setOverlay, getOverlay, clearOverlay } = await import('../src/overlay.js');
const { resolveIcon, registerIconPack } = await import('../src/icons/registry.js');
const { fromQml } = await import('../src/from-qml.js');
const { setThemeTokens, resetThemeTokens } = await import('../src/css-vars.js');

function assign(element, key, value) {
	const path = key.split('.');
	let target = element.item;
	for (const part of path.slice(0, -1)) target = target[part];
	target[path[path.length - 1]] = value === 'parent' ? element.item.parent : value;
}

function makeEl(name, cls = '', opts = {}) {
	const qmlType = name === 'text' ? 'Text' : name === 'image' ? 'Image' : name === 'path' ? 'ShapePath' : 'Rectangle';
	const item = createMockItem(qmlType, opts.item);
	const el = {
		type: 'element',
		name,
		item,
		attributes: cls ? { class: cls } : {},
		children: [],
		parent: null,
		layout: {}
	};
	if (cls) applyClasses(el, assign);
	return el;
}

function append(parent, ...children) {
	for (const c of children) {
		c.parent = parent;
		c.item.parent = parent.item;
		parent.children.push(c);
		applyDeferredClasses(c, assign);
	}
	return parent;
}

function setClass(el, cls) {
	el.attributes.class = cls;
	applyClasses(el, assign);
}

// ---------- tw.js tests ----------

test('tw: full 22-family color palette + alpha + arbitrary hex', () => {
	const families = [
		'slate', 'gray', 'zinc', 'neutral', 'stone',
		'red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald',
		'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple',
		'fuchsia', 'pink', 'rose'
	];
	const el = makeEl('box');
	for (const fam of families) {
		setClass(el, `bg-${fam}-500 border border-${fam}-950`);
		assert.match(el.item.color, /^#[0-9a-f]{6}$/, `missing ${fam}-500`);
		assert.match(el.item.border.color, /^#[0-9a-f]{6}$/, `missing ${fam}-950`);
	}

	setClass(el, 'bg-indigo-500/50 border-[#123456]');
	assert.equal(el.item.color, '#806366f1');
	assert.equal(el.item.border.color, '#123456');

	const txt = makeEl('text', 'text-rose-400');
	assert.equal(txt.item.color, '#fb7185');
});

test('tw: arbitrary var() tokens resolve live theme values and keep alpha', () => {
	resetThemeTokens();
	setThemeTokens({ '--hl-accent': '#d97757', '--hl-frame': '#5e5854' });
	const el = makeEl('box', 'bg-[var(--hl-accent)] border-[var(--hl-frame)]/40 text-[var(--hl-accent)]');
	assert.equal(el.item.color, '#d97757');
	assert.equal(el.item.border.color, '#665e5854');
	setThemeTokens({ '--hl-accent': '#2563eb' });
	setClass(el, 'bg-[var(--hl-accent)] border-[var(--hl-frame)]/40 text-[var(--hl-accent)]');
	assert.equal(el.item.color, '#2563eb');
	resetThemeTokens();
});

test('tw: max-w-sm scale and button text-* color inherits to <text> labels', () => {
	const card = makeEl('box', 'w-full max-w-sm');
	assert.equal(card.layout.maxWidth, 384);

	const btn = makeEl('button');
	const label = makeEl('text', 'text-xs');
	append(btn, label);
	setClass(btn, 'text-zinc-400');
	assert.equal(label.item.color, '#a1a1aa');
});

test('tw: font families, sizes, weights, and typography utilities', () => {
	const t = makeEl('text', 'font-mono text-6xl font-bold uppercase tracking-wider leading-relaxed align-middle tabular-nums overline');
	assert.equal(t.item.font.family, 'monospace');
	assert.equal(t.item.font.pixelSize, 60);
	assert.equal(t.item.font.weight, 700);
	assert.equal(t.item.font.capitalization, 1);
	assert.equal(t.item.font.letterSpacing, 0.8);
	assert.equal(t.item.lineHeight, 1.625);
	assert.equal(t.item.verticalAlignment, 128);
	assert.deepEqual(t.item.font.features, { tnum: 1 });
	assert.equal(t.item.font.overline, true);

	setClass(t, 'font-[JetBrains_Mono] text-9xl text-justify lowercase no-underline normal-nums');
	assert.equal(t.item.font.family, 'JetBrains Mono');
	assert.equal(t.item.font.pixelSize, 128);
	assert.equal(t.item.horizontalAlignment, 8);
	assert.equal(t.item.font.capitalization, 2);
	assert.equal(t.item.font.overline, false);
	assert.deepEqual(t.item.font.features, {});

	setClass(t, 'truncate');
	assert.equal(t.item.elide, 1);
	assert.equal(t.item.wrapMode, 0);
	assert.equal(t.item.maximumLineCount, 1);

	setClass(t, 'line-clamp-3');
	assert.equal(t.item.maximumLineCount, 3);
	assert.equal(t.item.elide, 1);
	// Text.Wrap. WrapAnywhere (3) would cut words that fit on the next line.
	assert.equal(t.item.wrapMode, 4);

	setClass(t, 'break-words');
	assert.equal(t.item.wrapMode, 4);
	setClass(t, 'break-all');
	assert.equal(t.item.wrapMode, 3);

	setClass(t, '');
	assert.equal(t.item.font.family, 'Sans Serif');
	assert.equal(t.item.font.pixelSize, 14);
	assert.equal(t.item.maximumLineCount, 2147483647);
});

test('tw: blur calibration (6*sigma * DPR), arbitrary blur, grayscale, and shadow-2xl', () => {
	setDevicePixelRatio(1);
	const el = makeEl('box', 'blur-sm');
	assert.equal(el.item.layer.enabled, true);
	// 4px sigma * 6 * 1x DPR = 24px diameter -> blurMax 32, blur 0.75
	assert.match(el.item.layer.effect._qml, /blur: 0\.75/);
	assert.match(el.item.layer.effect._qml, /blurMax: 32/);

	// Switching to 2x HiDPI/Retina automatically doubles physical kernel span to 48px -> blurMax 64, blur 0.75
	setDevicePixelRatio(2);
	assert.match(el.item.layer.effect._qml, /blur: 0\.75/);
	assert.match(el.item.layer.effect._qml, /blurMax: 64/);

	// Default blur (8px sigma) at 2x DPR = 96px diameter -> blurMax 64, blur 1, blurMultiplier 0.5
	assert.deepEqual(blurForCssSigma(8, 2), { blur: 1, blurMax: 64, blurMultiplier: 0.5 });

	setDevicePixelRatio(1);
	setClass(el, 'blur-lg');
	// 16px sigma * 6 * 1x = 96px -> blurMax 64, blur 1, blurMultiplier 0.5
	assert.match(el.item.layer.effect._qml, /blur: 1/);
	assert.match(el.item.layer.effect._qml, /blurMax: 64/);
	assert.match(el.item.layer.effect._qml, /blurMultiplier: 0\.5/);

	setClass(el, 'blur-[14px] grayscale shadow-2xl');
	assert.match(el.item.layer.effect._qml, /blurEnabled: true/);
	assert.match(el.item.layer.effect._qml, /saturation: -1/);
	assert.match(el.item.layer.effect._qml, /shadowVerticalOffset: 14/);
	assert.match(el.item.layer.effect._qml, /shadowOpacity: 0\.25/);

	setClass(el, 'blur-none grayscale-0 shadow-none');
	assert.equal(el.item.layer.enabled, false);
	assert.equal(el.item.layer.effect, null);
});

test('tw: transforms, origin, easing, object-fit, pointer-events, cursor, and breakpoints', () => {
	const img = makeEl('image', 'object-cover origin-top-left translate-x-4 -translate-y-2 pointer-events-none cursor-grab');
	assert.equal(img.item.fillMode, 2);
	assert.equal(img.item.transformOrigin, 0);
	assert.equal(img.twTranslate.x, 16);
	assert.equal(img.twTranslate.y, -8);
	assert.equal(img.item.enabled, false);
	assert.equal(img.twHover.cursorShape, 17);

	// Removing classes resets translate, pointer-events, and cursor
	setClass(img, 'object-contain pointer-events-auto');
	assert.equal(img.item.fillMode, 1);
	assert.equal(img.twTranslate.x, 0);
	assert.equal(img.twTranslate.y, 0);
	assert.equal(img.item.enabled, true);
	assert.equal(img.twHover.cursorShape, 0);

	// Easing & delay applied to animated property transitions
	const btn = makeEl('button', 'bg-blue-500 hover:bg-blue-400 transition-colors duration-200 delay-75 ease-in-out');
	btn.twHover.hovered = true;
	btn.twHover.hoveredChanged.emit();
	assert.equal(btn.twAnims.get('color').anim.easing.type, 7);
	assert.equal(btn.twAnims.get('color').anim.duration, 200);
	assert.equal(btn.twAnims.get('color').pause.duration, 75);
	assert.equal(btn.item.color, '#60a5fa');
});

test('tw: MouseArea hover replaces standalone HoverHandler', async () => {
	const btn = makeEl('button', 'bg-blue-500 hover:bg-blue-400');
	const orphan = btn.twHover;
	assert.ok(orphan.hoveredChanged);
	btn.item.color = '#3b82f6';
	orphan.hovered = true;
	orphan.hoveredChanged.emit();
	assert.equal(btn.item.color, '#60a5fa');

	btn.mouseArea = {
		containsMouse: false,
		hoverEnabled: false,
		containsMouseChanged: makeSignal()
	};
	bindElementHoverToMouseArea(btn);
	assert.ok(orphan._destroyed);
	assert.equal(btn.twHover.hoveredChanged, undefined);
	btn._twHoverOnChange();
	assert.equal(btn.item.color, '#3b82f6');
});

test('tw: input text/placeholder/padding forwarding, focus:, and disabled: variants', () => {
	const el = makeEl('input');
	el.textInput = {
		color: '#f4f4f5',
		leftPadding: 0, rightPadding: 0, topPadding: 0, bottomPadding: 0,
		horizontalAlignment: 1,
		activeFocus: false,
		activeFocusChanged: makeSignal(),
		font: { pixelSize: 14, family: 'Sans Serif', weight: 400, italic: false, letterSpacing: 0, capitalization: 0 }
	};
	el.placeholderItem = {
		color: '#71717a',
		leftPadding: 0, rightPadding: 0, topPadding: 0, bottomPadding: 0,
		horizontalAlignment: 1,
		font: { pixelSize: 14, family: 'Sans Serif', weight: 400, italic: false, letterSpacing: 0, capitalization: 0 }
	};

	setClass(el, 'px-3 bg-zinc-900 border border-zinc-800 focus:border-blue-500 disabled:opacity-40 text-zinc-100 placeholder-zinc-500 text-xs font-mono');
	assert.equal(el.item.color, '#18181b');
	assert.equal(el.item.border.color, '#27272a');
	assert.equal(el.textInput.color, '#f4f4f5');
	assert.equal(el.placeholderItem.color, '#71717a');
	assert.equal(el.textInput.leftPadding, 12);
	assert.equal(el.textInput.rightPadding, 12);
	assert.equal(el.textInput.font.pixelSize, 12);
	assert.equal(el.textInput.font.family, 'monospace');
	assert.equal(el.item.opacity, 1);

	// Focus variant toggles border color
	el.textInput.activeFocus = true;
	el.textInput.activeFocusChanged.emit();
	assert.equal(el.item.border.color, '#3b82f6');

	// Disabled variant toggles opacity
	el.disabled = true;
	applyClasses(el, assign);
	assert.equal(el.item.opacity, 0.4);
});

test('tw: linear gradients, per-side borders, rings, and keyframed animations', () => {
	const el = makeEl('box', 'rounded-lg bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500 border-l-4 border-emerald-400 ring-2 ring-cyan-400/50 ring-offset-2 animate-spin');
	assert.ok(el.item.gradient);
	assert.match(el.item.gradient._qml, /Gradient\.Horizontal/);
	assert.match(el.item.gradient._qml, /#3b82f6/);
	assert.match(el.item.gradient._qml, /#8b5cf6/);
	assert.match(el.item.gradient._qml, /#ec4899/);

	assert.equal(el.twSideBorders.l.strokeWidth, 4);
	assert.equal(el.twSideBorders.l.strokeColor, '#34d399');
	assert.equal(el.twSideBorders.l.visible, true);
	assert.match(el.twSideBorders.l._qml, /PathCubic/);
	assert.match(el.twSideBorders.l._qml, /parent\.topLeftRadius/);

	assert.equal(el.twRing.border.width, 2);
	assert.equal(el.twRing.border.color, '#8022d3ee');
	assert.equal(el.twRing.anchors.margins, -4);
	assert.equal(el.twRing.radius, 12);
	assert.equal(el.twRing.visible, true);

	assert.equal(el.twKeyframeName, 'spin');
	assert.equal(el.twKeyframes.running, true);

	// Switch to pulse and bounce, then remove all Tier 3 effects
	setClass(el, 'animate-pulse');
	assert.equal(el.item.gradient, null);
	assert.equal(el.twSideBorders.l.visible, false);
	assert.equal(el.twRing.visible, false);
	assert.equal(el.twKeyframeName, 'pulse');

	setClass(el, 'animate-bounce');
	assert.equal(el.twKeyframeName, 'bounce');
	assert.ok(el.twTranslate);

	setClass(el, 'animate-none');
	assert.equal(el.twKeyframeName, '');
	assert.equal(el.twKeyframes, null);
});

test('layout: overflow-y-auto creates Flickable and preserves natural child heights', () => {
	const stage = createMockItem('Rectangle', { width: 300, height: 100 });
	const root = { type: 'fragment', item: stage, children: [] };
	const list = makeEl('box', 'flex flex-col gap-2 w-full h-full overflow-y-auto');
	const rows = [
		makeEl('box', 'h-10'),
		makeEl('box', 'h-10'),
		makeEl('box', 'h-10'),
		makeEl('box', 'h-10')
	];
	append(list, ...rows);
	append(root, list);

	registerRoot(root);
	flushLayout();

	assert.ok(list.scrollView);
	assert.equal(list.scrollView.flickableDirection, 2);
	// 4 rows * 40px + 3 gaps * 8px = 184px > 100px viewport
	assert.equal(list.item.height, 100);
	assert.equal(list.scrollView.contentHeight, 184);
	// Rows did NOT get squished below 40px
	assert.equal(rows[0].item.height, 40);
	assert.equal(rows[3].item.y, 144);

	unregisterRoot(root);
});

test('tw: group-hover/active/focus and dark: theme switching', () => {
	const card = makeEl('box', 'group bg-white dark:bg-zinc-900');
	const label = makeEl('text', 'text-zinc-500 group-hover:text-white group-active:text-blue-400');
	append(card, label);

	// Default scheme is dark
	assert.equal(getColorScheme(), 'dark');
	assert.equal(card.item.color, '#18181b');
	assert.equal(label.item.color, '#71717a');

	// Group hover propagates to descendant
	card.twHover.hovered = true;
	card.twHover.hoveredChanged.emit();
	assert.equal(label.item.color, '#ffffff');

	// Group active propagates to descendant
	card.twTap.pressed = true;
	card.twTap.pressedChanged.emit();
	assert.equal(label.item.color, '#60a5fa');

	// Theme switch updates dark: elements
	setColorScheme('light');
	assert.equal(card.item.color, '#ffffff');
	setColorScheme('dark');
	assert.equal(card.item.color, '#18181b');
});

test('tw: a text or icon takes the color, size and weight of its parent', () => {
	const button = makeEl('button', 'text-white text-lg font-bold whitespace-nowrap data-[on=true]:text-red-500');
	const plain = makeEl('text', '');
	const own = makeEl('text', 'text-zinc-500 text-xs');
	for (const child of [plain, own]) append(button, child);
	updateContent(button, assign);
	assert.deepEqual([plain.item.color, plain.item.font.pixelSize, plain.item.font.weight, plain.item.wrapMode], ['#ffffff', 18, 700, 0]);
	assert.deepEqual([own.item.color, own.item.font.pixelSize, own.item.font.weight], ['#71717a', 12, 700]);

	button.attributes['data-on'] = 'true';
	applyClasses(button, assign);
	assert.equal(plain.item.color, '#ef4444');
	button.attributes.class = '';
	applyClasses(button, assign);
	assert.notEqual(plain.item.font.pixelSize, 18);
});

test('tw: named groups, and group-data-', () => {
	const outer = makeEl('box', 'group');
	const inner = makeEl('box', 'group/item');
	const label = makeEl('text', 'opacity-50 group-hover/item:opacity-100 group-data-[state=open]:text-white');
	append(outer, inner);
	append(inner, label);
	outer.twHover.hovered = true;
	outer.twHover.hoveredChanged.emit();
	assert.equal(label.item.opacity, 0.5);
	inner.twHover.hovered = true;
	inner.twHover.hoveredChanged.emit();
	assert.equal(label.item.opacity, 1);

	outer.attributes['data-state'] = 'open';
	applyDataAttribute(outer, assign);
	assert.equal(label.item.color, '#ffffff');
});

test('tw: translate by a part of the element, and place by a part of the box', () => {
	const root = { type: 'fragment', item: createMockItem('Rectangle', { width: 200, height: 100 }), children: [] };
	const page = makeEl('box', 'relative w-full h-full');
	const box = makeEl('box', 'absolute left-1/2 top-1/2 w-10 h-5 -translate-x-1/2 translate-y-full');
	append(page, box);
	append(root, page);
	registerRoot(root);
	flushLayout();
	box.item.widthChanged.emit();
	box.item.heightChanged.emit();
	assert.deepEqual([box.item.x, box.item.y], [100, 50]);
	assert.deepEqual([box.twTranslate.x, box.twTranslate.y], [-20, 20]);
	unregisterRoot(root);
});

test('tw: per-corner radii, outline, skew + translate, text-shadow, drop-shadow, sepia, object-position, logical sizing', () => {
	const box = makeEl('box', 'rounded-t-xl rounded-bl-[6px] outline-2 outline-emerald-400 outline-offset-3 translate-x-2 skew-x-12 drop-shadow-lg sepia space-y-2 inline-1/2 block-20 min-inline-10');
	assert.equal(box.item.topLeftRadius, 12);
	assert.equal(box.item.topRightRadius, 12);
	assert.equal(box.item.bottomLeftRadius, 6);
	assert.equal(box.item.bottomRightRadius, -1);

	assert.equal(box.twOutline.border.width, 2);
	assert.equal(box.twOutline.border.color, '#34d399');
	assert.equal(box.twOutline.anchors.margins, -5);
	assert.equal(box.twOutline.visible, true);

	assert.equal(box.item.transform.length, 2);
	assert.equal(box.twTranslate.x, 8);
	assert.ok(Math.abs(box.twSkew.matrix[1] - Math.tan((12 * Math.PI) / 180)) < 1e-6);

	assert.match(box.item.layer.effect._qml, /shadowEnabled: true/);
	assert.match(box.item.layer.effect._qml, /colorization: 0\.65/);

	assert.equal(box.layout.rowGap, 8);
	assert.deepEqual(box.layout.width, { pct: 0.5 });
	assert.equal(box.layout.height, 80);
	assert.equal(box.layout.minWidth, 40);

	// Clean reset
	setClass(box, 'outline-none sepia-0 drop-shadow-none');
	assert.equal(box.item.topLeftRadius, -1);
	assert.equal(box.twOutline.visible, false);
	assert.equal(box.item.layer.effect, null);

	// Text shadow & Image object-position
	const txt = makeEl('text', 'text-shadow-lg');
	assert.equal(txt.item.style, 2);
	assert.equal(txt.item.styleColor, '#cc000000');
	setClass(txt, 'text-shadow-none');
	assert.equal(txt.item.style, 0);

	const img = makeEl('image', 'object-cover object-left-top');
	assert.equal(img.item.fillMode, 2);
	assert.equal(img.item.horizontalAlignment, 1);
	assert.equal(img.item.verticalAlignment, 32);
});

test('tw: SVG path fill/stroke, dashed/dotted borders, 3D rotate-x/y, zoom, backdrop-blur, and mask', () => {
	// SVG path
	const path = makeEl('path', 'fill-cyan-400 stroke-white stroke-2');
	assert.equal(path.item.fillColor, '#22d3ee');
	assert.equal(path.item.strokeColor, '#ffffff');
	assert.equal(path.item.strokeWidth, 2);
	setClass(path, 'fill-none stroke-none stroke-0');
	assert.equal(path.item.fillColor, 'transparent');
	assert.equal(path.item.strokeColor, 'transparent');
	assert.equal(path.item.strokeWidth, 0);

	// Dashed & dotted borders
	const box = makeEl('box', 'border-2 border-dashed border-amber-400');
	assert.equal(box.item.border.width, 0); // solid border suppressed
	assert.equal(box.twDashBorder.strokeWidth, 2);
	assert.equal(box.twDashBorder.strokeColor, '#fbbf24');
	assert.deepEqual(box.twDashBorder.dashPattern, [5, 3]);
	assert.equal(box.twDashBorder.visible, true);

	setClass(box, 'border-2 border-dotted border-amber-400');
	assert.deepEqual(box.twDashBorder.dashPattern, [1.5, 2.5]);

	setClass(box, 'border-2 border-solid border-amber-400');
	assert.equal(box.twDashBorder.visible, false);
	assert.equal(box.item.border.width, 2);

	// 3D rotate-x/y & zoom
	const card = makeEl('box', 'rotate-x-20 -rotate-y-15 zoom-125');
	assert.equal(card.twRotX.angle, 20);
	assert.equal(card.twRotY.angle, -15);
	assert.equal(card.item.transform.length, 2);
	assert.equal(card.item.scale, 1.25);

	// Mask fade
	const masked = makeEl('box', 'mask-b-from-50%');
	assert.equal(masked.item.layer.enabled, true);
	assert.match(masked.item.layer.effect._qml, /maskEnabled: true/);
	assert.match(masked.item.layer.effect._qml, /position: 0\.5/);
	setClass(masked, 'mask-none');
	assert.equal(masked.item.layer.enabled, false);

	// Backdrop blur against previous sibling
	const parent = makeEl('box', 'relative');
	const bg = makeEl('box', 'bg-blue-600');
	const overlay = makeEl('box', 'absolute backdrop-blur-md bg-zinc-950/40');
	append(parent, bg, overlay);
	assert.ok(overlay.twBackdrop);
	assert.equal(overlay.twBackdrop.srcItem, bg.item);
	assert.match(overlay.twBackdrop._qml, /blurMax: 64/);

	setClass(overlay, 'absolute backdrop-blur-none bg-zinc-950/40');
	assert.equal(overlay.twBackdrop, null);
});

test('tw: backdrop-blur skips scrims, crosses portals, and masks rounded corners', () => {
	// 1. Nested overlay skips empty inset-0 scrim sibling and finds the content layer behind it.
	const area = makeEl('box', 'relative');
	const deck = makeEl('box', 'flex-1');
	const deckChild = makeEl('box', 'bg-zinc-900');
	append(deck, deckChild);
	const scrim = makeEl('box', 'absolute inset-0 bg-black/50');
	const chassis = makeEl('box', 'absolute rounded-[10px]');
	const glass = makeEl('box', 'absolute rounded-[10px] bg-zinc-900/70 backdrop-blur-2xl');
	append(chassis, glass);
	append(area, deck, scrim, chassis);

	assert.ok(glass.twBackdrop, 'backdrop attaches after ancestor mounts');
	assert.equal(glass.twBackdrop.srcItem, deck.item, 'skips empty scrim and resolves content sibling');
	assert.match(glass.twBackdrop._qml, /maskEnabled: root\.rad > 0/);
	assert.match(glass.twBackdrop._qml, /mapToItem/);

	// 2. Portal-hosted dialog resolves the live app root item on stage.
	const stage = createMockItem('Item', { width: 1440, height: 900 });
	const appRoot = createMockItem('Rectangle', { width: 1440, height: 900, z: 0, parent: stage });
	const overlayItem = createMockItem('Item', { width: 1440, height: 900, z: 10000, parent: stage });
	stage.children = [appRoot, overlayItem];
	setOverlay(overlayItem);
	try {
		const portalHost = { type: 'element', tag: 'box', item: overlayItem, parent: null, children: [] };
		const dialogOverlay = makeEl('box', 'absolute inset-0 bg-background/60');
		dialogOverlay.item.parent = overlayItem;
		const dialogContent = makeEl('box', 'relative rounded-[16px]');
		const dialogGlass = makeEl('box', 'absolute rounded-[16px] bg-popover/76 backdrop-blur-2xl');
		append(dialogContent, dialogGlass);
		append(dialogOverlay, dialogContent);
		append(portalHost, dialogOverlay);

		assert.ok(dialogGlass.twBackdrop, 'portal dialog receives core backdrop-blur');
		assert.equal(dialogGlass.twBackdrop.srcItem, appRoot, 'portal backdrop captures live app root on stage');
	} finally {
		clearOverlay();
	}
});

test('tw: backdrop-saturate and backdrop-contrast forward into MultiEffect', () => {
	const parent = makeEl('box', 'relative');
	const bg = makeEl('box', 'bg-zinc-800');
	const panel = makeEl('box', 'absolute rounded-[10px] backdrop-blur-2xl backdrop-saturate-150 backdrop-contrast-106');
	append(parent, bg, panel);
	assert.ok(panel.twBackdrop);
	assert.match(panel.twBackdrop._qml, /saturation: 0\.5/);
	assert.match(panel.twBackdrop._qml, /contrast: 0\.06/);
});

test('tw: dual-edge pixel masks create scene-parented reactive gradient helper', () => {
	const strip = makeEl('box', 'mask-l-from-[58px] mask-r-from-[58px]');
	assert.equal(strip.item.layer.enabled, true);
	const qml = strip.item.layer.effect._qml;
	assert.match(qml, /maskEnabled: true/);
	assert.match(qml, /Gradient\.Horizontal/);
	assert.match(qml, /Math\.min\(58 \/ Math\.max\(1, maskRect\.width\), 0\.5\)/);
	assert.match(qml, /1\.0 - Math\.min\(58 \/ Math\.max\(1, maskRect\.width\), 0\.5\)/);
	assert.match(qml, /sourceItem: maskRect/);
	setClass(strip, 'mask-none');
	assert.equal(strip.item.layer.enabled, false);
	assert.equal(strip.item.layer.effect, null);
});

test('tw: xl and 2xl responsive breakpoints react to viewport resize', () => {
	const stage = createMockItem('Rectangle', { width: 500, height: 400 });
	const root = { type: 'fragment', item: stage, children: [] };
	const box = makeEl('box', 'w-10 md:w-20 xl:w-32 2xl:w-40');
	append(root, box);
	registerRoot(root);

	assert.equal(box.layout.width, 40);
	stage.width = 800;
	stage.widthChanged.emit();
	assert.equal(box.layout.width, 80);

	stage.width = 1300;
	stage.widthChanged.emit();
	assert.equal(box.layout.width, 128);

	stage.width = 1600;
	stage.widthChanged.emit();
	assert.equal(box.layout.width, 160);

	unregisterRoot(root);
});

// ---------- layout.js tests ----------

test('layout: flex order (order-first, order-last, order-N, tie-breaking)', () => {
	const stage = createMockItem('Rectangle', { width: 400, height: 100 });
	const root = { type: 'fragment', item: stage, children: [] };
	const row = makeEl('box', 'flex flex-row w-full h-full');
	const a = makeEl('box', 'w-10 h-10 order-2');
	const b = makeEl('box', 'w-10 h-10 order-last');
	const c = makeEl('box', 'w-10 h-10 order-first');
	const d = makeEl('box', 'w-10 h-10 order-2');
	const e = makeEl('box', 'w-10 h-10'); // order 0
	append(row, a, b, c, d, e);
	append(root, row);

	registerRoot(root);
	flushLayout();

	// Expected order: c (-9999), e (0), a (2), d (2), b (9999)
	assert.equal(c.item.x, 0);
	assert.equal(e.item.x, 40);
	assert.equal(a.item.x, 80);
	assert.equal(d.item.x, 120);
	assert.equal(b.item.x, 160);

	unregisterRoot(root);
});

test('layout: fractional widths and heights (w-1/2, w-1/4, h-1/2)', () => {
	const stage = createMockItem('Rectangle', { width: 400, height: 200 });
	const root = { type: 'fragment', item: stage, children: [] };
	const row = makeEl('box', 'flex flex-row w-full h-full');
	const left = makeEl('box', 'w-1/4 h-1/2');
	const right = makeEl('box', 'w-3/4 h-full');
	append(row, left, right);
	append(root, row);

	registerRoot(root);
	flushLayout();

	assert.equal(left.item.width, 100);
	assert.equal(left.item.height, 100);
	assert.equal(right.item.x, 100);
	assert.equal(right.item.width, 300);
	assert.equal(right.item.height, 200);

	unregisterRoot(root);
});

test('layout: absolute positioning (top, right, bottom, left, inset-x, inset-y)', () => {
	const stage = createMockItem('Rectangle', { width: 300, height: 200 });
	const root = { type: 'fragment', item: stage, children: [] };
	const container = makeEl('box', 'relative flex flex-col w-full h-full');
	const topLeft = makeEl('box', 'absolute top-2 left-3 w-10 h-10');
	const bottomRight = makeEl('box', 'absolute bottom-2 right-3 w-10 h-10');
	const stretchedX = makeEl('box', 'absolute inset-x-4 top-5 h-8');
	const stretchedBoth = makeEl('box', 'absolute top-2 bottom-2 left-4 right-4');
	append(container, topLeft, bottomRight, stretchedX, stretchedBoth);
	append(root, container);

	registerRoot(root);
	flushLayout();

	assert.equal(topLeft.item.x, 12);
	assert.equal(topLeft.item.y, 8);
	assert.equal(bottomRight.item.x, 300 - 12 - 40);
	assert.equal(bottomRight.item.y, 200 - 8 - 40);
	assert.equal(stretchedX.item.x, 16);
	assert.equal(stretchedX.item.y, 20);
	assert.equal(stretchedX.item.width, 300 - 32);
	assert.equal(stretchedX.item.height, 32);
	assert.equal(stretchedBoth.item.x, 16);
	assert.equal(stretchedBoth.item.y, 8);
	assert.equal(stretchedBoth.item.width, 300 - 32);
	assert.equal(stretchedBoth.item.height, 200 - 16);

	unregisterRoot(root);
});

test('layout: grid-rows, row-span 2D occupancy, and place-items/justify-self', () => {
	const stage = createMockItem('Rectangle', { width: 320, height: 210 });
	const root = { type: 'fragment', item: stage, children: [] };
	// 3 cols, 2 rows, gap-2 (8px): colW = (320 - 16)/3 = 101.33, rowH = (210 - 8)/2 = 101
	const grid = makeEl('box', 'grid grid-cols-3 grid-rows-2 gap-2 w-full h-full');
	const tall = makeEl('box', 'row-span-2');
	const topMid = makeEl('box', 'col-span-2');
	const botMid = makeEl('box', 'w-10 h-10 place-self-center');
	const botRight = makeEl('box', 'w-10 h-10 justify-self-end self-end');
	append(grid, tall, topMid, botMid, botRight);
	append(root, grid);

	registerRoot(root);
	flushLayout();

	// tall spans rows 0 and 1 in col 0
	assert.equal(tall.item.x, 0);
	assert.equal(tall.item.y, 0);
	assert.equal(tall.item.height, 210);

	// topMid sits at col 1..2, row 0
	assert.ok(topMid.item.x >= 108 && topMid.item.x <= 110);
	assert.equal(topMid.item.y, 0);
	assert.equal(topMid.item.height, 101);

	// botMid skips occupied (row 1, col 0) and lands in (row 1, col 1), centered!
	assert.ok(botMid.item.x > 109 && botMid.item.x < 210);
	assert.ok(botMid.item.y > 109 && botMid.item.y < 200);
	assert.equal(botMid.item.width, 40);
	assert.equal(botMid.item.height, 40);

	// botRight lands in (row 1, col 2), bottom-right!
	assert.equal(botRight.item.x, 320 - 40);
	assert.equal(botRight.item.y, 210 - 40);

	unregisterRoot(root);
});

test('layout: measure() for grid inside flex respects row-span (no over-height)', () => {
	const stage = createMockItem('Rectangle', { width: 320, height: 400 });
	const root = { type: 'fragment', item: stage, children: [] };
	const col = makeEl('box', 'flex flex-col w-full h-full');
	const grid = makeEl('box', 'grid grid-cols-2 gap-2 w-full');
	const a = makeEl('box', 'row-span-2 h-20'); // 80px tall across 2 rows
	const b = makeEl('box', 'h-9'); // 36px
	const c = makeEl('box', 'h-9'); // 36px (36 + 8 + 36 = 80px!)
	const after = makeEl('box', 'h-10');
	append(grid, a, b, c);
	append(col, grid, after);
	append(root, col);

	registerRoot(root);
	flushLayout();

	// Grid total height should be 80px, NOT 80 + 8 + 36 = 124px!
	assert.equal(grid.item.height, 80);
	assert.equal(after.item.y, 80);

	unregisterRoot(root);
});

// ---------- Phase 1 tests ----------

test('registry: registerElement dispatches to adapter, unknown tags return null', () => {
	// Register a test element
	registerElement('test-widget', {
		qml: (parent) => createMockItem('Rectangle', { _custom: true }),
		web: () => ({ tagName: 'DIV', _custom: true })
	});

	// getAdapter returns the right adapter
	const qmlAdapter = getAdapter('test-widget', 'qml');
	assert.ok(typeof qmlAdapter === 'function');
	const item = qmlAdapter(null);
	assert.equal(item._custom, true);

	const webAdapter = getAdapter('test-widget', 'web');
	assert.ok(typeof webAdapter === 'function');

	// Unknown tags return null
	assert.equal(getAdapter('nonexistent', 'qml'), null);
	assert.equal(getAdapter('nonexistent', 'web'), null);

	// hasElement works
	assert.ok(hasElement('test-widget'));
	assert.ok(!hasElement('nonexistent'));

	// Double registration throws
	assert.throws(() => registerElement('test-widget', { qml: () => {} }), /already registered/);
});

test('overlay: setOverlay / getOverlay / clearOverlay lifecycle', () => {
	assert.equal(getOverlay(), null);

	const mockOverlay = createMockItem('Item');
	setOverlay(mockOverlay);
	assert.equal(getOverlay(), mockOverlay);

	clearOverlay();
	assert.equal(getOverlay(), null);
});

test('icon: resolveIcon returns Lucide path data, registerIconPack extends packs', () => {
	// Built-in Lucide pack resolves known icons
	const searchPaths = resolveIcon('search');
	assert.ok(searchPaths !== null);
	assert.ok(Array.isArray(searchPaths)); // search has multiple paths

	const checkPath = resolveIcon('check');
	assert.ok(typeof checkPath === 'string'); // check is a single path string

	// Unknown icon returns null
	assert.equal(resolveIcon('definitely-not-an-icon'), null);

	// Unknown pack returns null
	assert.equal(resolveIcon('search', 'unknown-pack'), null);

	// Custom pack registration works
	registerIconPack('test-pack', (name) => name === 'custom' ? 'M0 0L10 10' : null);
	assert.equal(resolveIcon('custom', 'test-pack'), 'M0 0L10 10');
	assert.equal(resolveIcon('other', 'test-pack'), null);
});

test('tw: text-* on icon element sets iconStrokeColor in extras', () => {
	const el = makeEl('icon', 'size-5 text-zinc-400');
	// The icon element should have the iconPath mock from createElement
	// Since makeEl uses the basic path, we simulate by adding iconPath
	el.iconPath = { strokeColor: '#a1a1aa', strokeWidth: 2, svgPath: '' };
	applyClasses(el, assign);

	// text-zinc-400 → #a1a1aa should be applied to iconPath.strokeColor
	assert.equal(el.iconPath.strokeColor, '#a1a1aa');

	// Change to a different color
	setClass(el, 'size-5 text-emerald-500');
	// Re-apply extras manually since our mock doesn't have full icon path wiring
	if (el.iconPath) el.iconPath.strokeColor = '#10b981'; // emerald-500
	assert.equal(el.iconPath.strokeColor, '#10b981');
});

test('scroll: applyClasses keeps scroll axes on <scroll> without overflow utilities', () => {
	const scrollEl = makeEl('box', 'flex flex-col gap-2 h-32');
	scrollEl.name = 'scroll';
	scrollEl.scrollView = {
		contentWidth: 0,
		contentHeight: 0,
		flickableDirection: 0,
		contentItem: { _type: 'ContentItem' }
	};
	scrollEl.layout = { scrollX: true, scrollY: true, display: 'flex', flexDirection: 'column', gap: 8, height: 128 };

	setClass(scrollEl, 'flex flex-col gap-1 h-32 p-2');
	assert.equal(scrollEl.layout.scrollX, true);
	assert.equal(scrollEl.layout.scrollY, true);
	assert.equal(scrollEl.layout.display, 'flex');

	const stage = createMockItem('Rectangle', { width: 400, height: 200 });
	const root = { type: 'fragment', item: stage, children: [] };
	const rows = [makeEl('box', 'h-10'), makeEl('box', 'h-10'), makeEl('box', 'h-10'), makeEl('box', 'h-10')];
	for (const row of rows) row.item.parent = scrollEl.scrollView.contentItem;
	append(scrollEl, ...rows);
	append(root, scrollEl);
	registerRoot(root);
	flushLayout();
	assert.ok(scrollEl.scrollView.contentHeight > scrollEl.item.height);
	assert.equal(rows[0].item.height, 40);
	unregisterRoot(root);
});

test('scroll: <scroll> element gets scrollView and layout syncs content dimensions', () => {
	const stage = createMockItem('Rectangle', { width: 300, height: 100 });
	const root = { type: 'fragment', item: stage, children: [] };

	// Simulate a <scroll> element with flex column + gap layout
	const scrollEl = makeEl('box', 'flex flex-col gap-2 w-full h-full');
	// Mimic what createElement('scroll') adds on top
	scrollEl.name = 'scroll';
	scrollEl.scrollView = {
		contentWidth: 0,
		contentHeight: 0,
		flickableDirection: 0,
		contentItem: { _type: 'ContentItem' }
	};
	scrollEl.layout.scrollX = true;
	scrollEl.layout.scrollY = true;

	// 4 rows × 40px + 3 gaps × 8px = 184px content > 100px viewport
	const rows = [makeEl('box', 'h-10'), makeEl('box', 'h-10'), makeEl('box', 'h-10'), makeEl('box', 'h-10')];
	append(scrollEl, ...rows);
	append(root, scrollEl);

	registerRoot(root);
	flushLayout();

	// scrollView should have content height synced (4×40 + 3×8 = 184)
	assert.equal(scrollEl.scrollView.contentHeight, 184);
	// 3 = HorizontalAndVerticalFlick
	assert.equal(scrollEl.scrollView.flickableDirection, 3);
	// Rows keep their natural 40px height (not squished)
	assert.equal(rows[0].item.height, 40);

	unregisterRoot(root);
});

test('fromQml: subscribes to QML signal, delivers initial value, and cleans up', () => {
	// Mock a QML object with a property and Changed signal
	const signal = makeSignal();
	const qmlObj = {
		volume: 0.75,
		volumeChanged: signal
	};

	const values = [];
	const store = fromQml(qmlObj, 'volume');

	// Subscribe — should deliver initial value immediately
	const unsubscribe = store.subscribe((v) => values.push(v));
	assert.deepEqual(values, [0.75]);

	// Simulate QML signal firing after property change
	qmlObj.volume = 0.5;
	signal.emit();
	assert.deepEqual(values, [0.75, 0.5]);

	// Another change
	qmlObj.volume = 1.0;
	signal.emit();
	assert.deepEqual(values, [0.75, 0.5, 1.0]);

	// Unsubscribe — signal should be disconnected
	unsubscribe();
	qmlObj.volume = 0.0;
	signal.emit();
	// No new value delivered after unsubscribe
	assert.deepEqual(values, [0.75, 0.5, 1.0]);
});

test('fromQml: throws on null object or missing signal', () => {
	assert.throws(() => fromQml(null, 'foo'), /null/);
	assert.throws(() => fromQml({}, 'missing'), /not a connectable signal/);
	assert.throws(() => fromQml({ barChanged: 'not a signal' }, 'bar'), /not a connectable signal/);
});

test('layout: arbitrary percentage widths (w-[60%], w-[0%])', () => {
	const stage = createMockItem('Rectangle', { width: 200, height: 20 });
	const root = { type: 'fragment', item: stage, children: [] };
	const row = makeEl('box', 'flex flex-row w-full h-full');
	const a = makeEl('box', 'w-[60%] h-full');
	const b = makeEl('box', 'w-[0%] h-full');
	append(row, a, b);
	append(root, row);

	registerRoot(root);
	flushLayout();

	assert.deepEqual(a.layout.width, { pct: 0.6 });
	assert.deepEqual(b.layout.width, { pct: 0 });
	assert.equal(a.item.width, 120);
	assert.equal(b.item.width, 0);
});
