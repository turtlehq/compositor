#!/usr/bin/env node
// Quiet, targeted verification loop for examples/horizon.
//
//   node scripts/horizon-check.mjs              build + pure Horizon helper tests
//   node scripts/horizon-check.mjs --visual     build + QML visual checks + corner pixels
//   node scripts/horizon-check.mjs --stage      build + full QML stage suite (~40s)
//   node scripts/horizon-check.mjs --stage test_navigatorRowActionsAndIcons
//   node scripts/horizon-check.mjs --visual --no-build
//   node scripts/horizon-check.mjs --stage --jobs 4
//
// Add --js to combine pure tests with QML suites, --all-js to include the slow
// QML parity suites, --build-only to stop after building, --verbose to print
// child logs on success too. The stage suite shards across up to 4
// qmltestrunner processes by default; set --jobs N (or --jobs 1) to override.
// Named failures in a sharded run are retried once serially to absorb
// scheduling flake from parallel processes.
// Full logs always land in dist/horizon-check/logs/ (or
// dist/horizon-stage-test/logs/).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP = '../../apps/compositor/src/App.svelte';
const VISUAL_QML = 'test/qml/tst_horizon_visual.qml';
const STAGE_QML = 'test/qml/tst_horizon_stage.qml';
const QML_ENV = {
	QML_XHR_ALLOW_FILE_READ: '1',
	QT_FORCE_STDERR_LOGGING: '1',
	QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
	QT_QPA_PLATFORM: process.env.HORIZON_QML_PLATFORM || 'offscreen'
};

function parseArgs(argv) {
	const opts = { suites: new Set(), functions: [], buildOnly: false, noBuild: false, verbose: false, allJs: false, jobs: null };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--stage') opts.suites.add('stage');
		else if (arg === '--visual') opts.suites.add('visual');
		else if (arg === '--js') opts.suites.add('js');
		else if (arg === '--build-only') opts.buildOnly = true;
		else if (arg === '--no-build') opts.noBuild = true;
		else if (arg === '--verbose' || arg === '-v') opts.verbose = true;
		else if (arg === '--all-js') opts.allJs = true;
		else if (arg === '--jobs' || arg === '-j') {
			const next = argv[++i];
			const n = Number(next);
			if (!Number.isInteger(n) || n < 1) throw new Error('--jobs needs a positive integer');
			opts.jobs = n;
		} else if (arg.startsWith('--jobs=')) {
			const n = Number(arg.slice('--jobs='.length));
			if (!Number.isInteger(n) || n < 1) throw new Error('--jobs needs a positive integer');
			opts.jobs = n;
		} else if (arg === '--help' || arg === '-h') {
			const source = readFileSync(fileURLToPath(import.meta.url), 'utf8');
			const block = source.split('\n').slice(1).filter((line) => line.startsWith('//')).map((line) => line.replace(/^\/\/ ?/, ''));
			console.log(block.join('\n').trim());
			process.exit(0);
		} else if (arg === '--functions') {
			const next = argv[++i];
			if (!next) throw new Error('--functions needs a comma-separated list');
			opts.functions.push(...next.split(',').map((s) => s.trim()).filter(Boolean));
		} else if (arg.startsWith('-')) {
			throw new Error(`unknown option: ${arg}`);
		} else {
			opts.functions.push(arg);
		}
	}
	if (!opts.buildOnly && opts.suites.size === 0) opts.suites.add('js');
	return opts;
}

function logDir(outDir) {
	const dir = join(ROOT, outDir, 'logs');
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeLog(outDir, name, text) {
	const file = join(logDir(outDir), `${name}.log`);
	writeFileSync(file, text);
	return file;
}

function filterFailureLines(text, patterns, fallbackLines = 40) {
	const lines = text.split(/\r?\n/).filter(Boolean);
	const hits = [];
	for (let i = 0; i < lines.length; i++) {
		if (patterns.some((re) => re.test(lines[i]))) {
			for (let j = i; j < Math.min(lines.length, i + 4); j++) {
				if (!hits.includes(lines[j])) hits.push(lines[j]);
			}
		}
	}
	if (hits.length > 0) return hits.slice(0, 60).join('\n');
	return lines.slice(-fallbackLines).join('\n');
}

function build(outDir, verbose) {
	const started = Date.now();
	const env = { ...process.env, APP, OUT_DIR: outDir, HORIZON_TEST_PROBES: '1' };
	const res = spawnSync(process.execPath, ['build.mjs'], {
		cwd: ROOT,
		env,
		encoding: 'utf8',
		maxBuffer: 32 * 1024 * 1024
	});
	const output = [res.stdout, res.stderr].filter(Boolean).join('\n');
	const logPath = writeLog(outDir, 'build', output);
	if (res.status !== 0) {
		const detail = filterFailureLines(output, [/✘|\[ERROR\]|Error:|error:|Expected token|Could not resolve/], 50);
		throw new Error(`build failed (${Date.now() - started} ms)\n${detail}\nlog: ${logPath}`);
	}
	return { ms: Date.now() - started, logPath, output, verbose };
}

function pureTestFiles(allJs) {
	// Parity suites build the app and drive QML; keep the default loop on the
	// fast Node-side helpers, and let --all-js opt into everything.
	return readdirSync(join(ROOT, 'test'))
		.filter((f) => /^horizon-.*\.test\.mjs$/.test(f))
		.filter((f) => f !== 'horizon-stage.test.mjs')
		.filter((f) => allJs || !/-parity\.test\.mjs$/.test(f))
		.sort()
		.map((f) => join('test', f));
}

function runJs(files, verbose) {
	const started = Date.now();
	const res = spawnSync(process.execPath, ['--test', ...files], {
		cwd: ROOT,
		encoding: 'utf8',
		maxBuffer: 32 * 1024 * 1024
	});
	const output = [res.stdout, res.stderr].filter(Boolean).join('\n');
	const logPath = writeLog('dist/horizon-check', 'js', output);
	const pass = Number((/ℹ pass (\d+)/.exec(output) || /# pass (\d+)/.exec(output) || [])[1] || 0);
	const fail = Number((/ℹ fail (\d+)/.exec(output) || /# fail (\d+)/.exec(output) || [])[1] || 0);
	if (res.status !== 0 || fail > 0) {
		const detail = filterFailureLines(output, [/^not ok|✖|AssertionError|Expected|Actual|ERR_ASSERTION/], 50);
		throw new Error(`js tests failed: ${pass} passed, ${fail} failed\n${detail}\nlog: ${logPath}`);
	}
	if (verbose) console.log(output.trim());
	return { ms: Date.now() - started, files: files.length, pass, logPath };
}

function findQmlTestRunner() {
	if (process.env.QMLTESTRUNNER) return process.env.QMLTESTRUNNER;
	const which = spawnSync('sh', ['-c', 'command -v qmltestrunner'], { encoding: 'utf8' });
	if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
	for (const candidate of ['/usr/lib/qt6/bin/qmltestrunner', '/usr/bin/qmltestrunner']) {
		if (existsSync(candidate)) return candidate;
	}
	throw new Error('qmltestrunner not found; set QMLTESTRUNNER');
}

function discoverQmlTests(qmlFile) {
	const source = readFileSync(join(ROOT, qmlFile), 'utf8');
	const names = [];
	for (const match of source.matchAll(/^\s*function\s+(test_[A-Za-z0-9_]+)\s*\(/gm)) {
		if (!names.includes(match[1])) names.push(match[1]);
	}
	return names;
}

function qmlCaseName(qmlFile) {
	return qmlFile.endsWith('tst_horizon_stage.qml') ? 'HorizonStage' : 'HorizonVisual';
}

function qmlTargets(qmlFile, functions) {
	const caseName = qmlCaseName(qmlFile);
	return functions.map((f) => {
		const clean = f.replace(/\(\)$/, '');
		if (clean.includes('::')) return clean;
		const fn = clean.startsWith('test_') ? clean : `test_${clean}`;
		return `${caseName}::${fn}`;
	});
}

function parseQmlTotals(output) {
	const totals = /Totals:\s*(\d+) passed,\s*(\d+) failed,\s*(\d+) skipped/.exec(output);
	if (!totals) return null;
	return { pass: Number(totals[1]), fail: Number(totals[2]), skipped: Number(totals[3]) };
}

function harnessPasses(output) {
	return (output.match(/^PASS\s+: .*::(?:initTestCase|cleanupTestCase)\(\)/gm) || []).length;
}

function failedTestNames(output) {
	const names = [];
	for (const match of output.matchAll(/^FAIL!\s+: .*::(test_[A-Za-z0-9_]+)\(/gm)) {
		if (!names.includes(match[1])) names.push(match[1]);
	}
	return names;
}

function qmlRunFailed(res) {
	return Boolean(res.error) || res.status !== 0 || !res.totals || res.totals.fail > 0;
}

function runQmlProcess(logger, qmlFile, targets, timeoutMs) {
	return new Promise((resolveRun) => {
		const started = Date.now();
		const child = spawn(logger, ['-input', qmlFile, '-maxwarnings', '100000', ...targets], {
			cwd: ROOT,
			env: { ...process.env, ...QML_ENV },
			stdio: ['ignore', 'pipe', 'pipe'],
			timeout: timeoutMs
		});
		const chunks = [];
		child.stdout.on('data', (chunk) => chunks.push(chunk));
		child.stderr.on('data', (chunk) => chunks.push(chunk));
		let spawnError = null;
		child.on('error', (err) => {
			spawnError = err;
		});
		child.on('close', (status, signal) => {
			const output = Buffer.concat(chunks).toString('utf8');
			resolveRun({
				ms: Date.now() - started,
				status,
				signal,
				error: spawnError,
				output,
				totals: parseQmlTotals(output)
			});
		});
	});
}

async function runQml(label, outDir, qmlFile, functions, verbose, timeoutMs, jobsOption) {
	const started = Date.now();
	const logger = findQmlTestRunner();
	const requested = functions.length > 0 ? functions : discoverQmlTests(qmlFile);
	// Only the stage suite is sharded; visual checks capture shared screenshots.
	const shardable = qmlFile.endsWith('tst_horizon_stage.qml');
	const jobs = shardable
		? Math.max(1, Math.min(jobsOption ?? 4, availableParallelism(), requested.length || 1))
		: 1;
	const shards = Array.from({ length: jobs }, () => []);
	for (let i = 0; i < requested.length; i++) shards[i % jobs].push(requested[i]);
	const active = shards.filter((list) => list.length > 0);
	if (active.length <= 1) {
		const targets = qmlTargets(qmlFile, requested);
		let res = await runQmlProcess(logger, qmlFile, targets, timeoutMs);
		if (verbose) console.log(res.output.trim());
		let retryLog = null;
		let retried = [];
		if (qmlRunFailed(res) && !res.error) {
			const failed = failedTestNames(res.output);
			if (failed.length > 0) {
				const retry = await runQmlProcess(logger, qmlFile, qmlTargets(qmlFile, failed), timeoutMs);
				retryLog = writeLog(outDir, `${label}-retry`, retry.output);
				if (verbose) console.log(`--- ${label} retry ---\n${retry.output.trim()}`);
				if (!qmlRunFailed(retry)) {
					retried = failed;
					const retryPasses = retry.totals.pass - harnessPasses(retry.output);
					const pass = (res.totals?.pass ?? 0) + retryPasses;
					const logPath = writeLog(outDir, label, res.output + `\n# retried serially and passed: ${failed.join(', ')}\n${retry.output}`);
					return { ms: Date.now() - started, pass, fail: 0, skipped: res.totals?.skipped ?? 0, logPath, jobs: 1, retried };
				}
				res = retry;
			}
		}
		const logPath = writeLog(outDir, label, res.output);
		if (res.error) {
			throw new Error(`${label} failed to run: ${res.error.message}\nlog: ${logPath}`);
		}
		if (qmlRunFailed(res)) {
			const pass = res.totals?.pass ?? 0;
			const fail = res.totals?.fail ?? 1;
			const detail = filterFailureLines(res.output, [/FAIL!|Actual\s+\(|Expected\s+\(|ReferenceError|TypeError|SyntaxError|Error:|qml: /], 50);
			const retryNote = retryLog ? `\nretry log: ${retryLog}` : '';
			throw new Error(`${label} failed: ${pass} passed, ${fail} failed\n${detail}\nlog: ${logPath}${retryNote}`);
		}
		return { ms: Date.now() - started, pass: res.totals.pass, fail: res.totals.fail, skipped: res.totals.skipped, logPath, jobs: 1 };
	}

	const results = await Promise.all(
		active.map(async (shard, index) => {
			const res = await runQmlProcess(logger, qmlFile, qmlTargets(qmlFile, shard), timeoutMs);
			const shardLabel = `${label}-${index + 1}`;
			const shardLog = writeLog(outDir, shardLabel, res.output);
			return { shard, index, ...res, shardLog };
		})
	);
	let pass = results.reduce((sum, r) => sum + (r.totals?.pass ?? 0), 0);
	let fail = results.reduce((sum, r) => sum + (r.totals?.fail ?? 1), 0);
	const skipped = results.reduce((sum, r) => sum + (r.totals?.skipped ?? 0), 0);
	let combined = results
		.map((r, i) => `# shard ${i + 1}/${active.length}: ${r.shard.join(', ')}\n${r.output}`)
		.join('\n');
	if (verbose) {
		for (const r of results) {
			if (r.output.trim()) console.log(`--- ${label} shard ${r.index + 1} ---\n${r.output.trim()}`);
		}
	}
	const failures = results.filter((r) => qmlRunFailed(r));
	if (failures.length > 0) {
		// Parallel qmltestrunner processes can miss tight animation frame windows
		// under CPU contention. Retry only the named failures serially once before
		// reporting a real failure.
		const retryNames = [];
		for (const r of failures) {
			for (const name of failedTestNames(r.output)) {
				if (!retryNames.includes(name)) retryNames.push(name);
			}
		}
		const allIdentified = failures.every((r) => !r.error && r.totals && failedTestNames(r.output).length > 0);
		if (allIdentified && retryNames.length > 0) {
			const retry = await runQmlProcess(logger, qmlFile, qmlTargets(qmlFile, retryNames), timeoutMs);
			const retryLog = writeLog(outDir, `${label}-retry`, retry.output);
			if (verbose) console.log(`--- ${label} retry ---\n${retry.output.trim()}`);
			combined += `\n# retried serially: ${retryNames.join(', ')}\n${retry.output}`;
			if (!qmlRunFailed(retry)) {
				const retryPasses = retry.totals.pass - harnessPasses(retry.output);
				pass += retryPasses;
				fail = 0;
				const logPath = writeLog(outDir, label, combined);
				return { ms: Date.now() - started, pass, fail, skipped, logPath, jobs: active.length, retried: retryNames };
			}
			const retryDetail = filterFailureLines(retry.output, [/FAIL!|Actual\s+\(|Expected\s+\(|ReferenceError|TypeError|SyntaxError|Error:|qml: /], 20);
			combined += `\nretry failed:\n${retryDetail}`;
		}
		const logPath = writeLog(outDir, label, combined);
		const details = failures
			.map((r) => {
				const why = r.error ? r.error.message : filterFailureLines(r.output, [/FAIL!|Actual\s+\(|Expected\s+\(|ReferenceError|TypeError|SyntaxError|Error:|qml: /], 30);
				return `[shard ${r.index + 1}: ${r.shard.join(', ')}]\n${why}`;
			})
			.join('\n');
		throw new Error(`${label} failed: ${pass} passed, ${fail} failed across ${active.length} shards\n${details}\nretry log: ${logDir(outDir)}/${label}-retry.log\nlog: ${logPath}`);
	}
	const logPath = writeLog(outDir, label, combined);
	return { ms: Date.now() - started, pass, fail, skipped, logPath, jobs: active.length };
}

function magickInfo() {
	const probe = spawnSync('magick', ['-version'], { encoding: 'utf8' });
	if (probe.status === 0) return { magick: 'magick', identify: 'magick identify', convert: 'magick' };
	const probe2 = spawnSync('convert', ['-version'], { encoding: 'utf8' });
	if (probe2.status === 0) return { magick: null, identify: 'identify', convert: 'convert' };
	return null;
}

function runTool(command, args, binary = false) {
	const res = spawnSync(command, args, { encoding: binary ? null : 'utf8', maxBuffer: 16 * 1024 * 1024 });
	if (res.status !== 0) {
		throw new Error(`${command} ${args.join(' ')} failed: ${binary ? 'see stderr' : res.stderr || res.stdout}`);
	}
	return res.stdout;
}

function pngSize(tools, file) {
	if (tools.magick) {
		const out = runTool(tools.magick, ['identify', '-format', '%w %h', file]);
		const [w, h] = out.trim().split(/\s+/).map(Number);
		return { w, h };
	}
	const out = runTool('identify', ['-format', '%w %h', file]);
	const [w, h] = out.trim().split(/\s+/).map(Number);
	return { w, h };
}

function sampleRgb(tools, file, x, y, size = 5) {
	const left = Math.round(x - (size - 1) / 2);
	const top = Math.round(y - (size - 1) / 2);
	const args = [file, '-crop', `${size}x${size}+${left}+${top}`, '+repage', '-depth', '8', 'rgb:-'];
	const raw = tools.magick ? runTool(tools.magick, args, true) : runTool('convert', args, true);
	if (!Buffer.isBuffer(raw) || raw.length < size * size * 3) throw new Error(`pixel crop returned ${raw?.length ?? 0} bytes`);
	const sum = [0, 0, 0];
	const pixels = size * size;
	for (let i = 0; i < pixels; i++) {
		sum[0] += raw[i * 3];
		sum[1] += raw[i * 3 + 1];
		sum[2] += raw[i * 3 + 2];
	}
	return sum.map((v) => Math.round(v / pixels));
}

function maxDelta(a, b) {
	return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

function checkVisualPixels(outDir) {
	const settingsPng = join(ROOT, outDir, 'shots', 'settings.png');
	if (!existsSync(settingsPng)) throw new Error(`missing visual capture: ${settingsPng}`);
	const tools = magickInfo();
	if (!tools) return { skipped: true, reason: 'ImageMagick not found' };
	const { w, h } = pngSize(tools, settingsPng);
	const scale = w / 1440;
	if (Math.abs(h / 900 - scale) > 0.02) throw new Error(`unexpected screenshot size ${w}x${h}`);
	// Settings dialog is 960x680 centered in the 1440x900 root; radius 16.
	const dialog = { x: 240, y: 110, w: 960, h: 680 };
	const corners = [
		{ name: 'top-left', inside: [dialog.x + 1.2, dialog.y + 1.2], outside: [dialog.x - 4.5, dialog.y + 1.2] },
		{ name: 'top-right', inside: [dialog.x + dialog.w - 1.2, dialog.y + 1.2], outside: [dialog.x + dialog.w + 4.5, dialog.y + 1.2] },
		{ name: 'bottom-left', inside: [dialog.x + 1.2, dialog.y + dialog.h - 1.2], outside: [dialog.x - 4.5, dialog.y + dialog.h - 1.2] },
		{ name: 'bottom-right', inside: [dialog.x + dialog.w - 1.2, dialog.y + dialog.h - 1.2], outside: [dialog.x + dialog.w + 4.5, dialog.y + dialog.h - 1.2] }
	];
	const threshold = 12;
	let max = 0;
	const failures = [];
	const details = [];
	for (const corner of corners) {
		const cx = corner.inside[0] * scale;
		const cy = corner.inside[1] * scale;
		const rx = corner.outside[0] * scale;
		const ry = corner.outside[1] * scale;
		const cornerRgb = sampleRgb(tools, settingsPng, cx, cy);
		const outsideRgb = sampleRgb(tools, settingsPng, rx, ry);
		const delta = maxDelta(cornerRgb, outsideRgb);
		max = Math.max(max, delta);
		details.push(`${corner.name} corner=${cornerRgb.join(',')} outside=${outsideRgb.join(',')} Δ=${delta}`);
		if (delta > threshold) failures.push(`${corner.name}: corner Δ=${delta} > ${threshold} (${cornerRgb.join(',')} vs ${outsideRgb.join(',')})`);
	}
	if (failures.length > 0) {
		const cropFile = join(ROOT, outDir, 'fail-settings-corners.png');
		const crop = `${Math.round(dialog.w * scale) + 40}x${Math.round(dialog.h * scale) + 40}+${Math.round((dialog.x - 20) * scale)}+${Math.round((dialog.y - 20) * scale)}`;
		if (tools.magick) spawnSync(tools.magick, [settingsPng, '-crop', crop, '+repage', cropFile]);
		else spawnSync('convert', [settingsPng, '-crop', crop, '+repage', cropFile]);
		throw new Error(`settings glass corners are not masked:\n${failures.join('\n')}\nfull: ${settingsPng}\ncrop: ${cropFile}`);
	}
	return { maxDelta: max, cornerCount: corners.length, details };
}

async function main() {
	const opts = parseArgs(process.argv.slice(2));
	const timings = [];
	const outDirs = new Set();
	if (!opts.noBuild && !opts.buildOnly) {
		if (opts.suites.has('stage')) outDirs.add('dist/horizon-stage-test');
		// Pure --js tests do not read the bundle; skip the second build when
		// --stage already built the app.
		if (
			opts.suites.has('visual') ||
			(opts.suites.has('js') && !opts.suites.has('stage')) ||
			opts.suites.size === 0
		) outDirs.add('dist/horizon-check');
	}
	if (opts.suites.has('stage') && opts.suites.has('visual') && opts.noBuild === false) {
		// Both suites use fixed relative Host.qml paths.
		outDirs.add('dist/horizon-check');
		outDirs.add('dist/horizon-stage-test');
	}
	if (opts.buildOnly) outDirs.add('dist/horizon-check');
	if (opts.noBuild && (opts.suites.has('stage') || opts.suites.has('visual'))) {
		if (opts.suites.has('stage')) outDirs.add('dist/horizon-stage-test');
		if (opts.suites.has('visual')) outDirs.add('dist/horizon-check');
	}

	if (!opts.noBuild) {
		for (const outDir of [...outDirs].sort()) {
			const result = build(outDir, opts.verbose);
			timings.push(`✓ build ${outDir} (${result.ms} ms)`);
			if (opts.verbose && result.output.trim()) console.log(result.output.trim());
		}
	}
	if (opts.buildOnly) {
		for (const line of timings) console.log(line);
		return;
	}

	if (opts.suites.has('js')) {
		const files = pureTestFiles(opts.allJs);
		const result = runJs(files, opts.verbose);
		timings.push(`✓ js horizon tests: ${result.pass} passed in ${result.files} files (${result.ms} ms)`);
	}

	if (opts.suites.has('visual')) {
		const shotsDir = join(ROOT, 'dist/horizon-check/shots');
		if (!opts.noBuild) {
			rmSync(shotsDir, { recursive: true, force: true });
		}
		mkdirSync(shotsDir, { recursive: true });
		const result = await runQml('visual', 'dist/horizon-check', VISUAL_QML, opts.functions, opts.verbose, 45_000, opts.jobs);
		timings.push(`✓ qml visual: ${result.pass} passed, ${result.fail} failed (${result.ms} ms)`);
		const pixels = checkVisualPixels('dist/horizon-check');
		if (pixels.skipped) timings.push(`· pixel corners skipped (${pixels.reason})`);
		else timings.push(`✓ pixel corners: ${pixels.cornerCount} clean, max Δ=${pixels.maxDelta}`);
	}

	if (opts.suites.has('stage')) {
		const result = await runQml('stage', 'dist/horizon-stage-test', STAGE_QML, opts.functions, opts.verbose, 180_000, opts.jobs);
		const shardNote = result.jobs > 1 ? `, ${result.jobs} jobs` : '';
		const retryNote = result.retried?.length ? `, retried ${result.retried.length} serially` : '';
		timings.push(`✓ qml stage${opts.functions.length ? ` [${opts.functions.join(', ')}]` : ''}: ${result.pass} passed, ${result.fail} failed (${result.ms} ms${shardNote}${retryNote})`);
	}

	for (const line of timings) console.log(line);
}

main().catch((err) => {
	console.error(`✗ ${err?.message ?? err}`);
	process.exit(1);
});
