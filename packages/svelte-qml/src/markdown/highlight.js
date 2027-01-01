// Zero-dependency, QV4-safe single-pass syntax highlighter for fenced code blocks.
// Emits `<text runs={…}>` runs colored with theme hue tokens (`magenta`, `green`,
// `orange`, `blue`, `cyan`, `red`, `muted-foreground`) so both Qt StyledText and
// the browser follow light, dark, and Omarchy themes live.

const LANG_ALIASES = {
	js: 'js', javascript: 'js', mjs: 'js', cjs: 'js', jsx: 'js',
	ts: 'js', typescript: 'js', tsx: 'js', svelte: 'js', qml: 'js',
	json: 'json', jsonc: 'json',
	py: 'py', python: 'py',
	sh: 'sh', bash: 'sh', zsh: 'sh', shell: 'sh',
	rs: 'rust', rust: 'rust',
	c: 'cpp', h: 'cpp', cpp: 'cpp', 'c++': 'cpp', cc: 'cpp', hpp: 'cpp', cxx: 'cpp',
	go: 'go', golang: 'go',
	css: 'css', scss: 'css',
	html: 'html', xml: 'html', svg: 'html',
	sql: 'sql',
	toml: 'ini', yaml: 'ini', yml: 'ini', ini: 'ini',
	diff: 'diff', patch: 'diff'
};

const KEYWORDS = {
	js: new Set([
		'async', 'await', 'break', 'case', 'catch', 'class', 'component', 'const', 'continue',
		'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'finally',
		'for', 'from', 'function', 'if', 'implements', 'import', 'in', 'instanceof', 'interface',
		'let', 'new', 'of', 'pragma', 'property', 'readonly', 'required', 'return', 'signal',
		'static', 'super', 'switch', 'this', 'throw', 'try', 'type', 'typeof', 'var', 'void',
		'while', 'with', 'yield'
	]),
	py: new Set([
		'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
		'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in',
		'is', 'lambda', 'match', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try',
		'while', 'with', 'yield'
	]),
	sh: new Set([
		'case', 'do', 'done', 'elif', 'else', 'esac', 'export', 'fi', 'for', 'function', 'if',
		'in', 'local', 'readonly', 'return', 'set', 'shift', 'then', 'trap', 'unset', 'until', 'while'
	]),
	rust: new Set([
		'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum',
		'extern', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut',
		'pub', 'ref', 'return', 'self', 'Self', 'static', 'struct', 'super', 'trait', 'type',
		'unsafe', 'use', 'where', 'while'
	]),
	cpp: new Set([
		'auto', 'bool', 'break', 'case', 'catch', 'char', 'class', 'const', 'constexpr',
		'continue', 'default', 'delete', 'do', 'double', 'else', 'enum', 'explicit', 'extern',
		'float', 'for', 'friend', 'if', 'inline', 'int', 'long', 'namespace', 'new', 'noexcept',
		'override', 'private', 'protected', 'public', 'return', 'short', 'signed', 'sizeof',
		'static', 'struct', 'switch', 'template', 'this', 'throw', 'try', 'typedef', 'typename',
		'unsigned', 'using', 'virtual', 'void', 'volatile', 'while'
	]),
	go: new Set([
		'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough',
		'for', 'func', 'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range',
		'return', 'select', 'struct', 'switch', 'type', 'var'
	]),
	sql: new Set([
		'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'AS', 'AND',
		'OR', 'NOT', 'IN', 'IS', 'NULL', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
		'CREATE', 'TABLE', 'INDEX', 'DROP', 'ALTER', 'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT',
		'DISTINCT', 'UNION', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'WITH'
	]),
	css: new Set(['@import', '@media', '@layer', '@keyframes', '@supports', '@theme', '!important'])
};

const ATOMS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity', 'True', 'False', 'None', 'nil', 'nullptr']);

const isIdentStart = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$';
const isIdent = (c) => isIdentStart(c) || (c >= '0' && c <= '9');
const isDigit = (c) => c >= '0' && c <= '9';
const isHex = (c) => isDigit(c) || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');

function pushRun(runs, text, color, italic) {
	if (!text) return;
	const prev = runs[runs.length - 1];
	if (prev && prev.color === color && Boolean(prev.italic) === Boolean(italic)) {
		prev.text += text;
		return;
	}
	const run = { text };
	if (color) run.color = color;
	if (italic) run.italic = true;
	runs.push(run);
}

function highlightDiff(text) {
	const runs = [];
	const lines = text.split('\n');
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] + (i < lines.length - 1 ? '\n' : '');
		let color;
		if (line.startsWith('@@')) color = 'cyan';
		else if (line.startsWith('+++') || line.startsWith('---')) color = 'muted-foreground';
		else if (line.startsWith('+')) color = 'green';
		else if (line.startsWith('-')) color = 'red';
		pushRun(runs, line, color);
	}
	return runs;
}

function highlightIni(text) {
	const runs = [];
	const lines = text.split('\n');
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const nl = i < lines.length - 1 ? '\n' : '';
		const trimmed = line.trimStart();
		if (trimmed.startsWith('#')) {
			pushRun(runs, line + nl, 'muted-foreground', true);
		} else if (trimmed.startsWith('[')) {
			pushRun(runs, line + nl, 'magenta');
		} else {
			const sep = line.search(/[:=]/);
			if (sep > 0) {
				pushRun(runs, line.slice(0, sep), 'blue');
				pushRun(runs, line[sep], undefined);
				const rest = line.slice(sep + 1);
				const valTrim = rest.trim();
				const color = /^["']/.test(valTrim)
					? 'green'
					: /^(true|false|null|~|-?\d+(\.\d+)?)$/i.test(valTrim)
						? 'orange'
						: undefined;
				pushRun(runs, rest + nl, color);
			} else {
				pushRun(runs, line + nl, undefined);
			}
		}
	}
	return runs;
}

/**
 * Tokenize fenced code into themed `<text runs={…}>` runs, or return `null` when
 * the language is unknown/empty (so callers can render plain text with zero overhead).
 *
 * @param {string} text
 * @param {string} [lang]
 * @returns {Array<{ text: string, color?: string, italic?: boolean }> | null}
 */
export function highlightCode(text, lang) {
	if (!text || !lang) return null;
	const mode = LANG_ALIASES[String(lang).trim().toLowerCase()];
	if (!mode) return null;
	if (mode === 'diff') return highlightDiff(text);
	if (mode === 'ini') return highlightIni(text);

	const runs = [];
	const n = text.length;
	const kw = KEYWORDS[mode];
	const hashComment = mode === 'py' || mode === 'sh';
	const slashComment = mode !== 'py' && mode !== 'sh' && mode !== 'html';
	const dashComment = mode === 'sql';
	const backtickString = mode === 'js' || mode === 'go' || mode === 'sh';
	let i = 0;

	while (i < n) {
		const c = text[i];
		const next = i + 1 < n ? text[i + 1] : '';

		// Comments
		if ((slashComment && c === '/' && next === '/') || (hashComment && c === '#') || (dashComment && c === '-' && next === '-')) {
			let end = text.indexOf('\n', i);
			if (end < 0) end = n;
			pushRun(runs, text.slice(i, end), 'muted-foreground', true);
			i = end;
			continue;
		}
		if (slashComment && c === '/' && next === '*') {
			let end = text.indexOf('*/', i + 2);
			end = end < 0 ? n : end + 2;
			pushRun(runs, text.slice(i, end), 'muted-foreground', true);
			i = end;
			continue;
		}
		if (mode === 'html' && c === '<' && text.slice(i, i + 4) === '<!--') {
			let end = text.indexOf('-->', i + 4);
			end = end < 0 ? n : end + 3;
			pushRun(runs, text.slice(i, end), 'muted-foreground', true);
			i = end;
			continue;
		}

		// C/C++ preprocessor directives
		if (mode === 'cpp' && c === '#' && (i === 0 || text[i - 1] === '\n')) {
			let end = i + 1;
			while (end < n && isIdent(text[end])) end++;
			pushRun(runs, text.slice(i, end), 'magenta');
			i = end;
			continue;
		}

		// Strings
		if (c === '"' || c === "'" || (backtickString && c === '`')) {
			const quote = c;
			let end = i + 1;
			while (end < n) {
				if (text[end] === '\\' && end + 1 < n) {
					end += 2;
					continue;
				}
				if (text[end] === quote) {
					end++;
					break;
				}
				if (quote !== '`' && text[end] === '\n') break;
				end++;
			}
			// JSON object keys stand out in blue; values in green.
			let color = 'green';
			if (mode === 'json' && quote === '"') {
				let look = end;
				while (look < n && (text[look] === ' ' || text[look] === '\t')) look++;
				if (text[look] === ':') color = 'blue';
			}
			pushRun(runs, text.slice(i, end), color);
			i = end;
			continue;
		}

		// HTML/XML tag names
		if (mode === 'html' && c === '<' && (next === '/' || isIdentStart(next))) {
			const slash = next === '/' ? 1 : 0;
			let end = i + 1 + slash;
			while (end < n && (isIdent(text[end]) || text[end] === '-' || text[end] === ':')) end++;
			pushRun(runs, text.slice(i, i + 1 + slash), undefined);
			pushRun(runs, text.slice(i + 1 + slash, end), 'magenta');
			i = end;
			continue;
		}

		// Numbers (including 0x hex)
		if (isDigit(c) || (c === '.' && isDigit(next))) {
			let end = i + 1;
			if (c === '0' && (next === 'x' || next === 'X')) {
				end = i + 2;
				while (end < n && (isHex(text[end]) || text[end] === '_')) end++;
			} else {
				while (end < n && (isDigit(text[end]) || text[end] === '.' || text[end] === '_')) end++;
				if (end < n && (text[end] === 'e' || text[end] === 'E')) {
					end++;
					if (end < n && (text[end] === '+' || text[end] === '-')) end++;
					while (end < n && isDigit(text[end])) end++;
				}
			}
			pushRun(runs, text.slice(i, end), 'orange');
			i = end;
			continue;
		}

		// CSS @rules or hex colors
		if (mode === 'css' && c === '#' && isHex(next)) {
			let end = i + 1;
			while (end < n && isHex(text[end])) end++;
			pushRun(runs, text.slice(i, end), 'orange');
			i = end;
			continue;
		}

		// Identifiers, keywords, atoms, types, function calls
		if (isIdentStart(c) || (mode === 'css' && c === '@')) {
			let end = i + 1;
			while (end < n && (isIdent(text[end]) || (mode === 'css' && text[end] === '-'))) end++;
			const word = text.slice(i, end);
			let color;
			if (ATOMS.has(word)) {
				color = 'orange';
			} else if (kw && (kw.has(word) || (mode === 'sql' && kw.has(word.toUpperCase())))) {
				color = 'magenta';
			} else if (c >= 'A' && c <= 'Z' && word.length > 1) {
				color = 'cyan';
			} else {
				let look = end;
				while (look < n && (text[look] === ' ' || text[look] === '\t')) look++;
				if (text[look] === '(') color = 'blue';
			}
			pushRun(runs, word, color);
			i = end;
			continue;
		}

		pushRun(runs, c, undefined);
		i++;
	}

	return runs;
}
