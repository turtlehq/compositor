// Pure-JS UI CSS parser & StyleIR lowering for scoped <style> blocks
// and inline `style="..."` directives (Phase 2 §1 & §3). Zero Qt dependencies.

const UNSUPPORTED_PROPS = new Set([
	'float', 'clear', 'columns', 'column-count', 'column-gap', 'table-layout',
	'border-collapse', 'border-spacing', 'caption-side', 'hyphens', 'writing-mode',
	'widows', 'orphans', 'content', 'appearance', 'accent-color', 'resize'
]);

const PAINT_QML_KEYS = new Set([
	'color', 'border.width', 'border.color', 'radius',
	'topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'
]);

function parsePx(raw) {
	const s = String(raw).trim();
	if (s === '0') return 0;
	const px = /^(-?\d+(?:\.\d+)?)px$/.exec(s);
	if (px) return Number(px[1]);
	const rem = /^(-?\d+(?:\.\d+)?)rem$/.exec(s);
	if (rem) return Number(rem[1]) * 16;
	const num = /^(-?\d+(?:\.\d+)?)$/.exec(s);
	if (num) return Number(num[1]);
	return null;
}

function parseDimValue(raw) {
	const s = String(raw).trim();
	if (s === '100%') return 'full';
	if (s === 'auto') return null;
	const pct = /^(\d+(?:\.\d+)?)%$/.exec(s);
	if (pct) return { pct: Number(pct[1]) / 100 };
	return parsePx(s);
}

/**
 * Parse semicolon-separated CSS declarations into a StyleIR slice.
 */
export function parseDeclarations(declBlock, warnings = []) {
	const qml = {};
	const layout = {};
	const fx = {};
	const vars = {};

	const parts = declBlock.split(';');
	for (const part of parts) {
		const colon = part.indexOf(':');
		if (colon < 0) continue;
		const prop = part.slice(0, colon).trim().toLowerCase();
		const val = part.slice(colon + 1).trim();
		if (!prop || !val) continue;

		if (prop.startsWith('--')) {
			vars[prop] = val;
			continue;
		}
		if (UNSUPPORTED_PROPS.has(prop)) {
			warnings.push(`Unsupported UI CSS property '${prop}' ignored on QML target`);
			continue;
		}

		switch (prop) {
			case 'display':
				if (val === 'flex' || val === 'grid') layout.display = val;
				else if (val === 'none') { qml.visible = false; layout.visible = false; }
				break;
			case 'flex-direction':
				layout.flexDirection = val;
				break;
			case 'flex-wrap':
				layout.flexWrap = val;
				break;
			case 'justify-content':
				layout.justifyContent = val;
				break;
			case 'align-items':
				layout.alignItems = val;
				break;
			case 'align-self':
				layout.alignSelf = val;
				break;
			case 'align-content':
				layout.alignContent = val;
				break;
			case 'flex-grow':
				if (Number.isFinite(Number(val))) layout.flexGrow = Number(val);
				break;
			case 'flex-shrink':
				if (Number.isFinite(Number(val))) layout.flexShrink = Number(val);
				break;
			case 'order':
				if (Number.isFinite(Number(val))) layout.order = Number(val);
				break;
			case 'position':
				if (val === 'relative' || val === 'absolute') layout.position = val;
				break;
			case 'gap': {
				const n = parsePx(val);
				if (n !== null) { layout.gap = n; qml.spacing = n; }
				break;
			}
			case 'row-gap': {
				const n = parsePx(val);
				if (n !== null) layout.rowGap = n;
				break;
			}
			case 'column-gap': {
				const n = parsePx(val);
				if (n !== null) layout.columnGap = n;
				break;
			}
			case 'width': {
				const d = parseDimValue(val);
				if (d !== undefined) {
					layout.width = d;
					if (typeof d === 'number') qml.width = d;
				}
				break;
			}
			case 'height': {
				const d = parseDimValue(val);
				if (d !== undefined) {
					layout.height = d;
					if (typeof d === 'number') qml.height = d;
				}
				break;
			}
			case 'min-width': {
				const d = parseDimValue(val);
				if (d !== undefined) layout.minWidth = d;
				break;
			}
			case 'max-width': {
				const d = parseDimValue(val);
				if (d !== undefined) layout.maxWidth = d;
				break;
			}
			case 'min-height': {
				const d = parseDimValue(val);
				if (d !== undefined) layout.minHeight = d;
				break;
			}
			case 'max-height': {
				const d = parseDimValue(val);
				if (d !== undefined) layout.maxHeight = d;
				break;
			}
			case 'top': case 'right': case 'bottom': case 'left': {
				const n = parsePx(val);
				if (n !== null) layout[prop] = n;
				break;
			}
			case 'padding': {
				const nums = val.split(/\s+/).map(parsePx);
				if (nums.every((n) => n !== null)) {
					const [t, r = t, b = t, l = r] = nums;
					layout.paddingTop = t; layout.paddingRight = r; layout.paddingBottom = b; layout.paddingLeft = l;
				}
				break;
			}
			case 'padding-top': { const n = parsePx(val); if (n !== null) layout.paddingTop = n; break; }
			case 'padding-right': { const n = parsePx(val); if (n !== null) layout.paddingRight = n; break; }
			case 'padding-bottom': { const n = parsePx(val); if (n !== null) layout.paddingBottom = n; break; }
			case 'padding-left': { const n = parsePx(val); if (n !== null) layout.paddingLeft = n; break; }
			case 'margin': {
				const nums = val.split(/\s+/).map(parsePx);
				if (nums.every((n) => n !== null)) {
					const [t, r = t, b = t, l = r] = nums;
					layout.marginTop = t; layout.marginRight = r; layout.marginBottom = b; layout.marginLeft = l;
				}
				break;
			}
			case 'margin-top': { const n = parsePx(val); if (n !== null) layout.marginTop = n; break; }
			case 'margin-right': { const n = parsePx(val); if (n !== null) layout.marginRight = n; break; }
			case 'margin-bottom': { const n = parsePx(val); if (n !== null) layout.marginBottom = n; break; }
			case 'margin-left': { const n = parsePx(val); if (n !== null) layout.marginLeft = n; break; }
			case 'background':
			case 'background-color':
				qml.color = val;
				break;
			case 'color':
				qml.textColor = val;
				break;
			case 'border-radius': {
				const n = parsePx(val);
				if (n !== null) qml.radius = n;
				else if (val.includes('var(')) qml.radius = val;
				break;
			}
			case 'border-width': {
				const n = parsePx(val);
				if (n !== null) qml['border.width'] = n;
				else if (val.includes('var(')) qml['border.width'] = val;
				break;
			}
			case 'border-color':
				qml['border.color'] = val;
				break;
			case 'border': {
				const m = /^(\d+(?:\.\d+)?px)\s+solid\s+(.+)$/i.exec(val);
				if (m) {
					qml['border.width'] = parsePx(m[1]);
					qml['border.color'] = m[2].trim();
				}
				break;
			}
			case 'font-size': {
				const n = parsePx(val);
				if (n !== null) qml['font.pixelSize'] = n;
				break;
			}
			case 'font-weight':
				if (/^\d+$/.test(val)) qml['font.weight'] = Number(val);
				else if (val === 'bold') qml['font.weight'] = 700;
				else if (val === 'normal') qml['font.weight'] = 400;
				break;
			case 'font-family':
				qml['font.family'] = val.replace(/^['"]|['"]$/g, '');
				break;
			case 'opacity':
				if (Number.isFinite(Number(val))) qml.opacity = Number(val);
				break;
			case 'z-index':
				if (Number.isFinite(Number(val))) qml.z = Number(val);
				break;
			case 'overflow':
				if (val === 'hidden') qml.clip = true;
				else if (val === 'visible') qml.clip = false;
				else if (val === 'auto' || val === 'scroll') { qml.clip = true; layout.scrollX = true; layout.scrollY = true; }
				break;
		}
	}

	const hasPaint =
		Object.keys(qml).some((k) => PAINT_QML_KEYS.has(k)) ||
		Object.keys(fx).length > 0;

	return { qml, layout, fx, vars, hasPaint };
}

/**
 * Compute CSS selector specificity as a comparable integer (id*100 + class/attr/pseudo*10 + tag).
 */
export function selectorSpecificity(sel) {
	let score = 0;
	const ids = sel.match(/#[a-zA-Z0-9_-]+/g);
	const classes = sel.match(/\.[a-zA-Z0-9_-]+/g);
	const attrs = sel.match(/\[[^\]]+\]/g);
	const pseudos = sel.match(/:[a-zA-Z-]+/g);
	const stripped = sel
		.replace(/#[a-zA-Z0-9_-]+/g, '')
		.replace(/\.[a-zA-Z0-9_-]+/g, '')
		.replace(/\[[^\]]+\]/g, '')
		.replace(/:[a-zA-Z-]+(?:\([^)]*\))?/g, '')
		.trim();
	if (ids) score += ids.length * 100;
	if (classes) score += classes.length * 10;
	if (attrs) score += attrs.length * 10;
	if (pseudos) score += pseudos.length * 10;
	if (stripped && stripped !== '*') score += 1;
	return score;
}

function parseMediaQuery(cond) {
	const media = {};
	const minW = /min-width:\s*(\d+)px/.exec(cond);
	const maxW = /max-width:\s*(\d+)px/.exec(cond);
	const scheme = /prefers-color-scheme:\s*(dark|light)/.exec(cond);
	if (minW) media.minWidth = Number(minW[1]);
	if (maxW) media.maxWidth = Number(maxW[1]);
	if (scheme) media.prefersColorScheme = scheme[1];
	return media;
}

/**
 * Parse a CSS stylesheet (e.g. Svelte's compiled scoped `css.code`) into StyleRules.
 */
export function parseStylesheet(cssText) {
	const rules = [];
	const warnings = [];
	const clean = cssText.replace(/\/\*[\s\S]*?\*\//g, '');

	let i = 0;
	const len = clean.length;

	function parseBlock(media = null) {
		while (i < len) {
			while (i < len && /\s/.test(clean[i])) i++;
			if (i >= len || clean[i] === '}') { i++; return; }

			if (clean[i] === '@') {
				const brace = clean.indexOf('{', i);
				if (brace < 0) return;
				const header = clean.slice(i, brace).trim();
				i = brace + 1;
				if (header.startsWith('@media')) {
					parseBlock(parseMediaQuery(header));
				} else {
					// Skip unsupported @-block cleanly (e.g. @page)
					let depth = 1;
					while (i < len && depth > 0) {
						if (clean[i] === '{') depth++;
						else if (clean[i] === '}') depth--;
						i++;
					}
					warnings.push(`Ignored at-rule '${header.split(/\s+/)[0]}'`);
				}
				continue;
			}

			const brace = clean.indexOf('{', i);
			if (brace < 0) return;
			const selectorText = clean.slice(i, brace).trim();
			const close = clean.indexOf('}', brace + 1);
			if (close < 0) return;
			const body = clean.slice(brace + 1, close).trim();
			i = close + 1;

			const style = parseDeclarations(body, warnings);
			for (const rawSel of selectorText.split(',')) {
				const selector = rawSel.trim();
				if (!selector) continue;
				rules.push({
					selector,
					specificity: selectorSpecificity(selector),
					media,
					style
				});
			}
		}
	}

	parseBlock(null);
	return { rules, warnings };
}
