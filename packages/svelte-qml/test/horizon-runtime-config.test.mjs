import test from 'node:test';
import assert from 'node:assert/strict';
import {
	ADMIN_KEY_CREDENTIAL_REF,
	CLIENT_CONFIG_VERSION,
	DEFAULT_HUB_PORT,
	DEFAULT_LLM_MODEL,
	MUTED_SENDERS,
	PAIRING_TICKET_CREDENTIAL_REF,
	answersFromClientConfig,
	applyOnboardingAnswers,
	buildBriefConfig,
	buildBriefConfigFromClient,
	defaultClientConfig,
	formatFocusAreas,
	normalizeClientConfig,
	parseFocusAreas,
	parsePinnedRepos,
	renderSourcesJsonc,
	resolveClientRoots,
	serializeClientConfig
} from '../../../apps/compositor/src/runtime/client-config.js';
import { PROMPT_TEMPLATE, renderPrompt } from '../../../apps/compositor/src/runtime/prompt-template.js';
import {
	buildHubServiceConfig,
	parseRuntimeManifest,
	resolveRuntimeBinary,
	runtimeBinaryCandidates
} from '../../../apps/compositor/src/runtime/runtime-resolver.js';

function stripJsoncComments(raw) {
	return raw.replace(/^\s*\/\/.*$/gm, '');
}

test('horizon runtime config: focus areas, pinned repos and sources.jsonc match turtle-brief', () => {
	assert.deepEqual(parseFocusAreas('Work: alpha, Beta; ; Solo'), [
		{ name: 'Work', keywords: ['alpha', 'beta'] },
		{ name: 'Solo', keywords: ['solo'] }
	]);
	const formatted = formatFocusAreas([
		{ name: 'Work', keywords: ['alpha', 'beta'] },
		{ name: 'Solo', keywords: ['solo'] }
	]);
	assert.equal(formatted, 'Work: alpha, beta; Solo: solo');
	assert.deepEqual(parseFocusAreas(formatted), [
		{ name: 'Work', keywords: ['alpha', 'beta'] },
		{ name: 'Solo', keywords: ['solo'] }
	]);
	assert.deepEqual(parsePinnedRepos(' ~/repos/a, ~/repos/b , ~/repos/a '), ['~/repos/a', '~/repos/b']);

	const brief = buildBriefConfig({
		ownerName: 'Ada',
		draftTo: 'ada@example.com',
		focusAreas: 'Work: hubs; Home: garden',
		pinnedRepos: '~/repos/ui, ~/repos/turtleos'
	});
	assert.equal(brief.ownerName, 'Ada');
	assert.equal(brief.draftTo, 'ada@example.com');
	assert.equal(brief.llmModel, DEFAULT_LLM_MODEL);
	assert.equal(brief.notifier, 'auto');
	assert.equal(brief.viewer, 'auto');
	assert.equal(brief.scope, 'all');
	assert.deepEqual(brief.llmArgs, []);
	assert.deepEqual(brief.focusAreas, [
		{ name: 'Work', keywords: ['hubs'] },
		{ name: 'Home', keywords: ['garden'] }
	]);
	assert.deepEqual(brief.pinnedRepos, ['~/repos/ui', '~/repos/turtleos']);
	assert.deepEqual(brief.mutedSenders, MUTED_SENDERS);
	assert.ok(brief.mutedSenders !== MUTED_SENDERS, 'defaults are copied');

	const defaults = buildBriefConfig({ ownerName: '   ', focusAreas: '' });
	assert.equal(defaults.ownerName, 'the user');
	assert.equal(defaults.llmModel, 'claude-sonnet-5-5');
	assert.deepEqual(defaults.focusAreas, []);

	const jsonc = renderSourcesJsonc(brief);
	assert.ok(jsonc.startsWith('{\n  // turtle-brief sourcing config.'), 'has JSONC header comment');
	assert.ok(jsonc.endsWith('\n'));
	assert.equal(jsonc.split('\n')[0], '{');
	assert.ok(jsonc.split('\n')[1].trim().startsWith('//'));
	const parsed = JSON.parse(stripJsoncComments(jsonc));
	assert.deepEqual(parsed, brief);
});

test('horizon runtime config: normalize drops raw secrets and keeps credentialRef pointers', () => {
	const dirty = {
		version: 9,
		onboarded: true,
		onboardingCompletedAt: '2027-01-02T00:00:00.000Z',
		profile: { ownerName: ' Ada ', draftTo: 'ada@example.com' },
		focusAreas: 'Work: hubs',
		pinnedRepos: ['~/repos/ui'],
		scope: '   ',
		llm: { command: 'ollama', model: '', args: ['run', 7] },
		notifier: '',
		viewer: 'none',
		roots: { briefsDir: '/b', notesDir: '/n', reposDir: '/r' },
		connectors: { mail: false, calendar: true, repos: 'yes' },
		pairing: { host: 'peer.local:4310', ticket: 'raw-ticket', ticketRef: 'secret:pairing/ticket' },
		runtime: {
			hubUrl: 'http://127.0.0.1:4400',
			port: '4400',
			hubDir: '/hub',
			hubConfigFile: '/hub/.trellis-db.json',
			adminKey: 'raw-admin-key',
			apiKey: 'raw-api-key',
			jwtSecret: 'raw-jwt',
			launchToken: 'raw-launch-token'
		},
		adminKey: 'top-level-secret'
	};
	const config = normalizeClientConfig(dirty);
	assert.equal(config.version, CLIENT_CONFIG_VERSION);
	assert.equal(config.onboarded, true);
	assert.equal(config.profile.ownerName, ' Ada ');
	assert.equal(config.scope, 'all');
	assert.equal(config.llm.command, 'ollama');
	assert.equal(config.llm.model, DEFAULT_LLM_MODEL);
	assert.deepEqual(config.llm.args, ['run']);
	assert.equal(config.notifier, 'auto');
	assert.equal(config.viewer, 'none');
	assert.equal(config.pinnedRepos, '~/repos/ui');
	assert.deepEqual(config.connectors, { mail: false, calendar: true, repos: true, notes: true });
	assert.equal(config.pairing.host, 'peer.local:4310');
	assert.equal(config.pairing.ticketRef, 'secret:pairing/ticket');
	assert.equal('ticket' in config.pairing, false);
	assert.equal(config.runtime.port, 4400);
	assert.equal(config.runtime.adminKeyCredentialRef, ADMIN_KEY_CREDENTIAL_REF);
	const text = serializeClientConfig(dirty);
	for (const secret of ['raw-admin-key', 'raw-api-key', 'raw-jwt', 'raw-launch-token', 'raw-ticket', 'top-level-secret']) {
		assert.equal(text.includes(secret), false, `serialized config must not contain ${secret}`);
	}
	const round = normalizeClientConfig(JSON.parse(serializeClientConfig(config)));
	assert.deepEqual(round, config);

	const invalid = normalizeClientConfig({ runtime: { port: 99999 }, onboarded: 'yes' });
	assert.equal(invalid.runtime.port, DEFAULT_HUB_PORT);
	assert.equal(invalid.onboarded, false);
	assert.deepEqual(normalizeClientConfig(null), defaultClientConfig());
});

test('horizon runtime config: onboarding answers persist profile, roots, connectors and ticket refs only', () => {
	const initial = defaultClientConfig();
	const answers = {
		ownerName: 'Ada Lovelace',
		draftTo: 'ada@example.com',
		focusAreas: 'Work: hubs, graph',
		pinnedRepos: '~/repos/ui, ~/repos/turtleos',
		scope: 'all',
		llmCommand: 'ollama',
		llmModel: 'qwen3',
		notifier: 'auto',
		viewer: 'auto',
		briefsDir: '/data/briefs',
		notesDir: '/data/notes',
		reposDir: '~/repos',
		connectors: { mail: true, calendar: false, repos: true, notes: false },
		pairingHost: 'peer.example:4310',
		pairingTicket: 'super-secret-ticket'
	};
	const next = applyOnboardingAnswers(initial, answers, {
		now: '2027-01-02T12:00:00.000Z',
		pairingTicketRef: PAIRING_TICKET_CREDENTIAL_REF
	});
	assert.equal(next.onboarded, true);
	assert.equal(next.onboardingCompletedAt, '2027-01-02T12:00:00.000Z');
	assert.equal(next.profile.ownerName, 'Ada Lovelace');
	assert.equal(next.focusAreas, 'Work: hubs, graph');
	assert.equal(next.pinnedRepos, '~/repos/ui, ~/repos/turtleos');
	assert.equal(next.llm.command, 'ollama');
	assert.equal(next.llm.model, 'qwen3');
	assert.equal(next.roots.briefsDir, '/data/briefs');
	assert.deepEqual(next.connectors, { mail: true, calendar: false, repos: true, notes: false });
	assert.equal(next.pairing.host, 'peer.example:4310');
	assert.equal(next.pairing.ticketRef, PAIRING_TICKET_CREDENTIAL_REF);
	assert.equal(serializeClientConfig(next).includes('super-secret-ticket'), false, 'raw ticket is never persisted');

	const withoutRef = applyOnboardingAnswers(initial, answers, { now: '2027-01-02T12:00:00.000Z' });
	assert.equal(withoutRef.pairing.ticketRef, '');
	assert.equal(serializeClientConfig(withoutRef).includes('super-secret-ticket'), false);

	const cleared = applyOnboardingAnswers(next, {}, { clearPairingTicket: true, now: '2027-01-02T12:01:00.000Z' });
	assert.equal(cleared.pairing.ticketRef, '');

	const answersBack = answersFromClientConfig(next);
	assert.equal(answersBack.ownerName, 'Ada Lovelace');
	assert.equal(answersBack.focusAreas, 'Work: hubs, graph');
	assert.deepEqual(answersBack.connectors, { mail: true, calendar: false, repos: true, notes: false });
	assert.equal(answersBack.pairingTicketRef, PAIRING_TICKET_CREDENTIAL_REF);

	const brief = buildBriefConfigFromClient(next);
	assert.equal(brief.ownerName, 'Ada Lovelace');
	assert.equal(brief.llmCommand, 'ollama');
	assert.equal(brief.llmModel, 'qwen3');
	assert.deepEqual(brief.focusAreas, [{ name: 'Work', keywords: ['hubs', 'graph'] }]);

	assert.deepEqual(resolveClientRoots(next, { briefsDir: '/default/b', notesDir: '/default/n', reposDir: '/default/r' }), {
		briefsDir: '/data/briefs',
		notesDir: '/data/notes',
		reposDir: '~/repos'
	});
	assert.deepEqual(resolveClientRoots(initial, { briefsDir: '/default/b', notesDir: '/default/n', reposDir: '/default/r' }), {
		briefsDir: '/default/b',
		notesDir: '/default/n',
		reposDir: '/default/r'
	});

	assert.ok(PROMPT_TEMPLATE.includes('{{owner}}'));
	assert.equal(renderPrompt('Ada'), PROMPT_TEMPLATE);
});

test('horizon runtime resolver: env, manifest, candidates and hub service config', () => {
	const paths = {
		platform: 'linux',
		home: '/home/tester',
		dataDir: '/home/tester/.local/share/trellis',
		runtimeBundleDir: '/opt/turtle/runtime',
		runtimeManifestFile: '/opt/turtle/runtime/manifest.json',
		hubDir: '/home/tester/.local/share/trellis/hub',
		hubConfigFile: '/home/tester/.local/share/trellis/hub/.trellis-db.json',
		launchTokenFile: '/run/user/1000/turtle/launch-token'
	};
	const files = new Map();
	const runtime = {
		getRuntimeEnv: (name) => (name === 'TURTLE_RUNTIME_BIN' ? '/custom/trellis' : ''),
		runtimeFileExists: (p) => files.has(p),
		readRuntimeFile: (p) => files.get(p) || ''
	};
	assert.deepEqual(resolveRuntimeBinary({ runtime, paths }), {
		program: '/custom/trellis',
		args: [],
		source: 'env',
		version: ''
	});

	const manifest = {
		version: '0.2.0',
		platform: 'linux',
		arch: 'x64',
		hub: { program: 'bin/trellis', args: ['--quiet'] }
	};
	assert.deepEqual(parseRuntimeManifest(manifest), {
		version: '0.2.0',
		platform: 'linux',
		arch: 'x64',
		program: 'bin/trellis',
		args: ['--quiet']
	});
	assert.deepEqual(parseRuntimeManifest({ bin: './run.sh' }), {
		version: '',
		platform: '',
		arch: '',
		program: './run.sh',
		args: []
	});
	assert.equal(parseRuntimeManifest({ hub: {} }), null);
	assert.equal(parseRuntimeManifest(null), null);

	files.set(paths.runtimeManifestFile, JSON.stringify(manifest));
	const envless = { ...runtime, getRuntimeEnv: () => '' };
	assert.deepEqual(resolveRuntimeBinary({ runtime: envless, paths }), {
		program: '/opt/turtle/runtime/bin/trellis',
		args: ['--quiet'],
		source: 'manifest',
		version: '0.2.0',
		manifestFile: paths.runtimeManifestFile
	});

	files.set(paths.runtimeManifestFile, '{not json');
	files.set('/home/tester/.local/share/trellis/runtime/bin/trellis', '');
	assert.deepEqual(resolveRuntimeBinary({ runtime: envless, paths }), {
		program: '/home/tester/.local/share/trellis/runtime/bin/trellis',
		args: [],
		source: 'candidate',
		version: ''
	});
	assert.equal(resolveRuntimeBinary({ runtime: envless, paths: { ...paths, runtimeManifestFile: '' } }).program, '/home/tester/.local/share/trellis/runtime/bin/trellis');

	const empty = { ...envless, runtimeFileExists: () => false };
	assert.equal(resolveRuntimeBinary({ runtime: empty, paths }), null);
	const win = runtimeBinaryCandidates({ platform: 'windows', home: 'C:/Users/Tester', dataDir: 'C:/Users/Tester/AppData/Local/TurtleOS', runtimeBundleDir: 'C:/Program Files/TurtleOS/resources/app/runtime' });
	assert.ok(win.includes('C:/Users/Tester/AppData/Local/TurtleOS/runtime/bin/trellis.exe'));
	assert.ok(win.includes('C:/Program Files/TurtleOS/resources/app/runtime/bin/trellis.exe'));
	for (let i = 0; i < win.length; i++) assert.equal(win.indexOf(win[i]), i, 'candidates are deduped');

	const cfg = buildHubServiceConfig({
		binary: { program: 'bun', args: ['/opt/runtime/cli.ts'] },
		paths,
		port: 4310,
		launchToken: 'tok-abc'
	});
	assert.equal(cfg.program, 'bun');
	assert.deepEqual(cfg.args, ['/opt/runtime/cli.ts', 'db', 'serve', '--host', '127.0.0.1', '--port', '4310', '--config-dir', paths.hubDir]);
	assert.equal(cfg.cwd, paths.hubDir);
	assert.equal(cfg.healthUrl, 'http://127.0.0.1:4310/health');
	assert.equal(cfg.env.TURTLE_LAUNCH_TOKEN, 'tok-abc');
	assert.equal(cfg.env.TRELLIS_HUB_DIR, paths.hubDir);
	assert.equal(cfg.env.TURTLE_HUB_CONFIG, paths.hubConfigFile);
	assert.equal(cfg.maxRestarts, -1);
	assert.equal(cfg.autoRestart, true);
	assert.equal(cfg.healthIntervalMs, 500);
	assert.equal(cfg.healthTimeoutMs, 1500);
});
