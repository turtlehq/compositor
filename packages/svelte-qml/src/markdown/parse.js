// Markdown as plain data: a list of blocks, whose text is a list of runs that
// `<text runs={…}>` draws. For text that arrives bit by bit, only the end is read again.
//
//   { type: 'paragraph', runs }
//   { type: 'heading', level, runs }
//   { type: 'code', lang, text }
//   { type: 'quote', blocks }
//   { type: 'list', start, items: [{ checked, blocks }] }   start: null for bullets
//   { type: 'table', align, rows: [[runs]] }                the first row is the header
//   { type: 'rule' }
//
// A run is { text, bold, italic, strike, code, href }.
import MarkdownIt from 'markdown-it';

// HTML stays text: Qt has no page to put it in, and a reply may hold anything.
// Its own finder of bare addresses (linkify) doesn't work in Qt's engine; see addressesIn.
const reader = new MarkdownIt({ html: false, linkify: false });

const ADDRESS = /\bhttps?:\/\/[^\s<>"]+/g;

/** Split bare web addresses off a run. */
function addressesIn(run) {
	if (run.code || run.href || !run.text.includes('://')) return [run];
	const out = [];
	let done = 0;
	for (let m; (m = ADDRESS.exec(run.text)); ) {
		let href = m[0].replace(/[.,:;!?'*_~]+$/, '');
		// A closing bracket belongs to the address only if it was opened there.
		while (/[)\]]$/.test(href) && href.split(/[([]/).length < href.split(/[)\]]/).length) href = href.slice(0, -1).replace(/[.,:;!?]+$/, '');
		if (m.index > done) out.push({ ...run, text: run.text.slice(done, m.index) });
		out.push({ ...run, text: href, href });
		done = m.index + href.length;
	}
	ADDRESS.lastIndex = 0;
	if (done < run.text.length) out.push({ ...run, text: run.text.slice(done) });
	return out;
}

const MARKS = { strong: 'bold', em: 'italic', s: 'strike' };

function toRuns(tokens, breaks) {
	const runs = [];
	let style = {};
	const outer = [];
	const add = (text, extra) => {
		if (!text) return;
		const run = { text, ...style, ...extra };
		const last = runs[runs.length - 1];
		if (last && ['bold', 'italic', 'strike', 'code', 'href'].every((key) => last[key] === run[key])) last.text += text;
		else runs.push(run);
	};
	for (const token of tokens ?? []) {
		const mark = MARKS[token.type.replace(/_(open|close)$/, '')];
		if (token.type === 'link_open') {
			outer.push(style);
			style = { ...style, href: token.attrGet('href') };
		} else if (mark && token.nesting === 1) {
			outer.push(style);
			style = { ...style, [mark]: true };
		} else if (token.nesting === -1) style = outer.pop() ?? {};
		else if (token.type === 'softbreak') add(breaks ? '\n' : ' ');
		else if (token.type === 'hardbreak') add('\n');
		else if (token.type === 'code_inline') add(token.content, { code: true });
		// Not loaded: a picture in a reply could tell its server what was read.
		else if (token.type === 'image') add(token.content || token.attrGet('src'), { href: token.attrGet('src') });
		else add(token.content);
	}
	const list = [];
	for (const run of runs) list.push(...addressesIn(run));
	return list;
}

/** Take "[ ] " or "[x] " off the start of a list item. */
function takeCheckbox(item) {
	const first = item.blocks[0]?.type === 'paragraph' ? item.blocks[0].runs[0] : null;
	const box = first && !first.code && !first.href && /^\[([ xX])\] /.exec(first.text);
	if (!box) return item;
	first.text = first.text.slice(4);
	item.checked = box[1] !== ' ';
	return item;
}

function toBlocks(tokens, breaks) {
	let at = 0;
	const inside = (close) => {
		const list = [];
		while (at < tokens.length && tokens[at].type !== close) {
			const block = next();
			if (block) list.push(block);
		}
		at++;
		return list;
	};
	const table = () => {
		const rows = [];
		const align = [];
		for (; tokens[at].type !== 'table_close'; at++) {
			const { type } = tokens[at];
			if (type === 'tr_open') rows.push([]);
			if (type !== 'th_open' && type !== 'td_open') continue;
			if (type === 'th_open') align.push(/center|right/.exec(tokens[at].attrGet('style') ?? '')?.[0] ?? 'left');
			rows[rows.length - 1].push(toRuns(tokens[at + 1].children, breaks));
		}
		at++;
		return { type: 'table', align, rows };
	};
	const next = () => {
		const token = tokens[at++];
		switch (token.type) {
			case 'paragraph_open':
			case 'heading_open': {
				const runs = toRuns(tokens[at].children, breaks);
				at += 2;
				return token.type === 'paragraph_open' ? { type: 'paragraph', runs } : { type: 'heading', level: Number(token.tag[1]), runs };
			}
			case 'fence':
			case 'code_block':
				return { type: 'code', lang: token.info.trim().split(/\s+/)[0], text: token.content.replace(/\n$/, '') };
			case 'blockquote_open':
				return { type: 'quote', blocks: inside('blockquote_close') };
			case 'bullet_list_open':
				return { type: 'list', start: null, items: inside('bullet_list_close') };
			case 'ordered_list_open':
				return { type: 'list', start: Number(token.attrGet('start') ?? 1), items: inside('ordered_list_close') };
			case 'list_item_open':
				return takeCheckbox({ checked: null, blocks: inside('list_item_close') });
			case 'table_open':
				return table();
			case 'hr':
				return { type: 'rule' };
			default:
				return null;
		}
	};
	const blocks = [];
	while (at < tokens.length) {
		const [line] = tokens[at].map ?? [0];
		const block = next();
		if (block) blocks.push({ block, line });
	}
	return blocks;
}

// "[name]: address", which links anywhere in the text can use.
const DEFINITION = /^ {0,3}\[[^\]\n]+\]:/m;

/**
 * Reads one text as it grows. `read` gives the same blocks as reading it whole, and
 * the same objects for blocks that didn't change.
 */
export class MarkdownReader {
	#text = '';
	#breaks = false;
	#blocks = []; // { block, start }

	/** @param {string} text  all of it, so far */
	read(text, { breaks = false } = {}) {
		text = text.replace(/\r\n?/g, '\n');
		// More text can still change the last block, or join it to the one before.
		const grown = text.startsWith(this.#text) && breaks === this.#breaks && !DEFINITION.test(text);
		const kept = grown ? this.#blocks.slice(0, -2) : [];
		const from = grown ? (this.#blocks[kept.length]?.start ?? 0) : 0;

		const starts = [from];
		for (let i = text.indexOf('\n', from); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
		const fresh = toBlocks(reader.parse(text.slice(from), {}), breaks);
		this.#blocks = kept.concat(fresh.map(({ block, line }) => ({ block, start: starts[line] })));
		this.#text = text;
		this.#breaks = breaks;
		return this.#blocks.map(({ block }) => block);
	}
}

/** Read a whole text once. */
export function parseMarkdown(text, options) {
	return new MarkdownReader().read(text, options);
}
