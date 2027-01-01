import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { MarkdownReader, parseMarkdown } from '../src/markdown/parse.js';
import { highlightCode } from '../src/markdown/highlight.js';
import { plainText, toQtText } from '../src/runs.js';
import { SAMPLE } from './qml/markdown-sample.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));

const one = (text, options) => parseMarkdown(text, options)[0];
const kinds = (blocks) => blocks.map((block) => block.type).join(' ');

test('markdown: every kind of block', () => {
	const blocks = parseMarkdown(SAMPLE);
	assert.equal(kinds(blocks), 'heading paragraph list quote table heading rule code paragraph');
	const [title, paragraph, list, quote, table, setext, , code] = blocks;
	assert.deepEqual(title, { type: 'heading', level: 1, runs: [{ text: 'Plan for ' }, { text: 'today', bold: true }] });
	assert.deepEqual(paragraph.runs.map((run) => run.text), [
		'A paragraph with ', 'emphasis', ', ', 'strong', ', ', 'gone', ', ', 'inline <code>', ' and a ', 'link',
		'. snake_case_name stays & so does 2 * 3 * 4. See ', 'https://svelte.dev/docs', '.'
	]);
	assert.deepEqual(paragraph.runs[9], { text: 'link', href: 'https://example.com' });
	assert.equal(list.start, 1);
	assert.equal(kinds(list.items[0].blocks), 'paragraph list code');
	assert.deepEqual(list.items[0].blocks[1].items.map((item) => item.checked), [null, true, false]);
	assert.deepEqual(list.items[0].blocks[1].items[1].blocks[0].runs, [{ text: 'done' }]);
	assert.equal(list.items[0].blocks[2].text, 'const a = 1 < 2 && "x";');
	assert.equal(kinds(quote.blocks), 'paragraph list');
	assert.deepEqual(table.align, ['left', 'right']);
	assert.deepEqual(table.rows[2], [[{ text: 'b | c' }], [{ text: '2' }]]);
	assert.equal(setext.level, 2);
	assert.equal(code.text, 'unclosed *marks* stay\n\n  indented');
});

test('markdown: marks can be nested, and single line breaks are kept if asked', () => {
	assert.deepEqual(one('**a *b `c`***').runs, [
		{ text: 'a ', bold: true },
		{ text: 'b ', bold: true, italic: true },
		{ text: 'c', bold: true, italic: true, code: true }
	]);
	assert.deepEqual(one('a\nb  \nc').runs, [{ text: 'a b\nc' }]);
	assert.deepEqual(one('a\nb', { breaks: true }).runs, [{ text: 'a\nb' }]);
});

test('markdown: bare addresses are links, without what follows them', () => {
	const hrefs = (text) => one(text).runs.filter((run) => run.href).map((run) => run.href);
	assert.deepEqual(hrefs('See https://a.com/x?y=1, (http://b.com/c) and https://en.wikipedia.org/wiki/Qt_(software).'), [
		'https://a.com/x?y=1', 'http://b.com/c', 'https://en.wikipedia.org/wiki/Qt_(software)'
	]);
	assert.deepEqual(hrefs('`https://a.com` and ahttps://b.com'), []);
});

test('markdown: nothing in a text is run or loaded', () => {
	assert.deepEqual(one('<img src=x onerror=alert(1)> <b>hi</b>').runs, [{ text: '<img src=x onerror=alert(1)> <b>hi</b>' }]);
	assert.equal(one('[x](javascript:alert(1))').runs[0].href, undefined);
	assert.deepEqual(one('![A cat](https://a.com/cat.png)').runs, [{ text: 'A cat', href: 'https://a.com/cat.png' }]);
});

test('markdown: text that arrives in pieces ends up the same as read whole', () => {
	const texts = [SAMPLE, SAMPLE.replace(/\n/g, '\r\n'), 'See [a][b].\n\nMore.\n\nAnd more.\n\n[b]: https://b.com\n', '- a\n\n- b\n\n\n  c\n\nd\n===\n'];
	let seed = 7;
	const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
	for (const text of texts) {
		const whole = parseMarkdown(text);
		for (let round = 0; round < 30; round++) {
			const reader = new MarkdownReader();
			const most = [1, 4, 30, 200][round % 4];
			let blocks;
			for (let end = 0; end < text.length; ) {
				end = Math.min(text.length, end + 1 + random(most));
				blocks = reader.read(text.slice(0, end));
				if (round < 4) assert.deepEqual(blocks, parseMarkdown(text.slice(0, end)));
			}
			assert.deepEqual(blocks, whole);
		}
	}
});

test('markdown: finished blocks stay the same objects', () => {
	const reader = new MarkdownReader();
	const before = reader.read('one\n\ntwo\n\nthree');
	const after = reader.read('one\n\ntwo\n\nthree and more');
	assert.equal(after[0], before[0]);
	assert.equal(after[2].runs[0].text, 'three and more');
	assert.equal(reader.read('Something else.').length, 1);
});

test('markdown: code syntax highlighting preserves plain text and stays on StyledText', () => {
	assert.equal(highlightCode('plain', ''), null);
	assert.equal(highlightCode('plain', 'unknownlang'), null);
	const js = 'const a = 1 < 2 && "x"; // note';
	const runs = highlightCode(js, 'js');
	assert.equal(plainText(runs), js);
	assert.equal(runs[0].color, 'magenta'); // const
	assert.ok(runs.some((r) => r.text === '1' && r.color === 'orange'));
	assert.ok(runs.some((r) => r.text === '"x"' && r.color === 'green'));
	assert.ok(runs.some((r) => r.text === '// note' && r.color === 'muted-foreground' && r.italic));
	const qt = toQtText(runs, { link: '#00f', codeBack: '#eee', size: 14, color: (name) => ({ magenta: '#a0f', orange: '#f80', green: '#0a0', 'muted-foreground': '#888' }[name]) });
	assert.equal(qt.rich, false, 'highlighted code stays on fast Text.StyledText');
	assert.match(qt.html, /<font color="#a0f">const<\/font>/);
	const json = '{"name": "matter", "count": 42}';
	const jsonRuns = highlightCode(json, 'json');
	assert.equal(plainText(jsonRuns), json);
	assert.ok(jsonRuns.some((r) => r.text === '"name"' && r.color === 'blue'));
	assert.ok(jsonRuns.some((r) => r.text === '"matter"' && r.color === 'green'));
	assert.ok(jsonRuns.some((r) => r.text === '42' && r.color === 'orange'));
});

test('markdown: drawn, selected, copied and grown in Qt', { skip: spawnSync('sh', ['-c', 'command -v qmltestrunner']).status !== 0 && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env, APP: 'test/qml/MarkdownApp.svelte', OUT_DIR: 'dist/markdown', QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1', QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const bundle = readFileSync(`${cwd}/dist/markdown/app.mjs`, 'utf8');
	assert.ok(bundle.includes('Qt.openUrlExternally('));
	writeFileSync(`${cwd}/dist/markdown/app.mjs`, bundle.replaceAll('Qt.openUrlExternally(', 'console.log("OPENED", '));
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_markdown.qml'], { cwd, env, timeout: 90_000 }).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});
	assert.match(stdout, /, 0 failed/);
	const combined = stdout + stderr;
	if (!/OPENED https:\/\/example\.com/.test(combined)) {
		// Offscreen hosts often route Text.linkAt clicks through QPlatformServices instead of JS openUrlExternally.
		assert.match(combined, /does not support QPlatformServices::openUrl/, 'link click reached platform open handler');
	} else {
		assert.match(combined, /OPENED https:\/\/example\.com/);
	}
	assert.doesNotMatch(combined, /svelte-qml:/, 'no error was logged');
});
