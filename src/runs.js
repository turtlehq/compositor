import { monoFamily } from './qt.js';

// Formatted text inside one <text>: `<text runs={[{ text: 'a ' }, { text: 'b', bold: true }]} />`.
// A run is { text, bold, italic, strike, code, href, color }.
// `color`, when set, names a theme token (such as 'blue', 'green', 'magenta', 'muted-foreground').

/** Whether a link may be opened. The text may come from anywhere. */
export const opens = (href) => /^(https?|mailto):/i.test(href ?? '');

export const plainText = (runs) => runs.map((run) => run.text).join('');

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text) => text.replace(/[&<>"]/g, (c) => ENTITIES[c]);

// Qt joins spaces and line breaks in formatted text, as HTML does.
const spaced = (text) =>
	escape(text)
		.replace(/ (?= )/g, '&nbsp;')
		.replace(/\n/g, '<br>');

/**
 * What Qt's Text draws. Its light format wraps and spaces just like plain text, but
 * has no second font, so only a text with code in it gets the full format, which
 * takes about five times as long to create.
 *
 * @param {object} look  { link, codeBack: colors, size: in px }
 * @returns {{ html: string, rich: boolean }}
 */
export function toQtText(runs, look) {
	const rich = runs.some((run) => run.code);
	let html = '';
	for (const run of runs) {
		let part = spaced(run.text);
		if (run.code) part = `<span style="font-family:'${monoFamily()}';font-size:${Math.round(look.size * 0.9)}px;background-color:${look.codeBack}">${part}</span>`;
		if (run.color) {
			const hex = look.color?.(run.color);
			if (hex) part = `<font color="${hex}">${part}</font>`;
		}
		if (run.strike) part = `<s>${part}</s>`;
		if (run.italic) part = `<i>${part}</i>`;
		if (run.bold) part = `<b>${part}</b>`;
		if (opens(run.href)) part = `<a href="${escape(run.href)}"${rich ? ` style="color:${look.link}"` : ''}>${part}</a>`;
		html += part;
	}
	return { html, rich };
}

/** What a browser shows. */
export function toDom(runs) {
	const wrap = (tag, inside) => {
		const el = document.createElement(tag);
		el.append(inside);
		return el;
	};
	return runs.map((run) => {
		const lines = run.text.split('\n');
		let node = document.createElement('span');
		lines.forEach((line, i) => node.append(...(i ? [document.createElement('br')] : []), line));
		if (run.code) {
			node = wrap('code', node);
			node.style.cssText = 'font-family:ui-monospace,Menlo,Consolas,monospace;font-size:0.9em;background:var(--color-muted);';
		}
		if (run.color && /^[a-z-]+$/.test(run.color)) {
			node.style.color = `var(--color-${run.color})`;
		}
		if (run.strike) node = wrap('s', node);
		if (run.italic) node = wrap('em', node);
		if (run.bold) {
			node = wrap('strong', node);
			node.style.fontWeight = 'bold';
		}
		if (opens(run.href)) {
			node = wrap('a', node);
			Object.assign(node, { href: run.href, target: '_blank', rel: 'noopener noreferrer' });
			node.style.cssText = 'color:var(--color-blue);text-decoration:underline;';
		}
		return node;
	});
}
