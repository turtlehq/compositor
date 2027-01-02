import test from 'node:test';
import assert from 'node:assert/strict';
import {
	KEYCHAIN_SERVICE,
	RUNTIME_DIR_MODE,
	RUNTIME_FILE_MODE
} from '../src/runtime-api.js';
import {
	ADMIN_KEY_CREDENTIAL_REF,
	ADMIN_KEY_SECRET_NAME,
	PAIRING_TICKET_CREDENTIAL_REF,
	PAIRING_TICKET_SECRET_NAME
} from '../../../apps/compositor/src/runtime/client-config.js';
import {
	bootstrapLocalRuntime,
	loadClientConfig,
	onboardingEnabled
} from '../../../apps/compositor/src/runtime/bootstrap.js';
import { PROMPT_TEMPLATE } from '../../../apps/compositor/src/runtime/prompt-template.js';

function fakePaths(root = '/home/tester') {
	const dataDir = `${root}/.local/share/trellis`;
	const configDir = `${root}/.config/today`;
	const runtimeDir = `${root}/.local/state/turtle`;
	const hubDir = `${dataDir}/hub`;
	const runtimeBundleDir = '/opt/turtle/runtime';
	return {
		available: true,
		platform: 'linux',
		home: root,
		dataDir,
		configDir,
		stateDir: `${root}/.local/state/today`,
		cacheDir: `${root}/.cache/turtle`,
		runtimeDir,
		logDir: `${runtimeDir}/log`,
		hubDir,
		briefsDir: `${root}/library/briefs`,
		notesDir: `${root}/library/notes`,
		reposDir: `${root}/repos`,
		sourcesFile: `${configDir}/sources.jsonc`,
		promptFile: `${configDir}/prompt.md`,
		clientConfigFile: `${configDir}/client.json`,
		hubConfigFile: `${hubDir}/.trellis-db.json`,
		secretFile: `${dataDir}/secrets/keychain.json`,
		launchTokenFile: `${runtimeDir}/launch-token`,
		appDir: '/opt/turtle/app',
		runtimeBundleDir,
		runtimeManifestFile: `${runtimeBundleDir}/manifest.json`
	};
}

function createFakeRuntime(opts = {}) {
	const paths = opts.paths || fakePaths(opts.root);
	const available = opts.available !== false;
	const platform = opts.platform || paths.platform || 'linux';
	if (paths.available !== available) paths.available = available;
	if (paths.platform !== platform) paths.platform = platform;
	const files = new Map();
	const dirs = new Map();
	const keychain = new Map();
	const calls = [];
	const env = { ...(opts.env || {}) };
	const services = new Map();
	const logs = new Map();
	const notifications = [];
	const subscribed = { onState: null, onHealth: null, onLog: null };
	let seq = 0;
	const caps = {
		available,
		platform,
		keychainBackend: opts.keychainBackend || (available ? 'file' : 'none'),
		notificationsAvailable: available ? opts.notificationsAvailable !== false : false,
		paths
	};
	const rt = {
		paths,
		files,
		dirs,
		keychain,
		calls,
		env,
		services,
		logs,
		notifications,
		subscribed,
		seedFile(path, content, mode = RUNTIME_FILE_MODE) {
			files.set(path, { content: String(content), mode });
			return rt;
		},
		seedDir(path, mode = RUNTIME_DIR_MODE) {
			dirs.set(path, mode);
			return rt;
		},
		seedKeychain(service, name, value) {
			keychain.set(`${service}/${name}`, String(value));
			return rt;
		},
		getRuntimeCapabilities: () => caps,
		getRuntimePaths: (overrides = {}) => ({ ...paths, ...overrides }),
		getRuntimeEnv: (name) => env[name] || '',
		ensureRuntimeDir(path, mode = RUNTIME_DIR_MODE) {
			calls.push(['ensureRuntimeDir', path, mode]);
			if (opts.failDirs && opts.failDirs.indexOf(path) !== -1) return false;
			dirs.set(path, mode);
			return true;
		},
		writeRuntimeFile(path, data, mode = RUNTIME_FILE_MODE) {
			calls.push(['writeRuntimeFile', path, String(data), mode]);
			if (opts.failWrites && opts.failWrites.indexOf(path) !== -1) return false;
			files.set(path, { content: String(data), mode });
			return true;
		},
		readRuntimeFile: (path) => (files.has(path) ? files.get(path).content : ''),
		runtimeFileExists: (path) => files.has(path),
		removeRuntimeFile(path) {
			files.delete(path);
			return true;
		},
		getRuntimeFileMode: (path) => (files.has(path) ? String(files.get(path).mode) : ''),
		getKeychainBackend: () => caps.keychainBackend,
		keychainRead: (service, name) => keychain.get(`${service}/${name}`) || '',
		keychainWrite(service, name, value) {
			calls.push(['keychainWrite', service, name, String(value)]);
			if (opts.failKeychainWrite) return false;
			keychain.set(`${service}/${name}`, String(value));
			return true;
		},
		keychainRemove(service, name) {
			calls.push(['keychainRemove', service, name]);
			keychain.delete(`${service}/${name}`);
			return true;
		},
		notificationsAvailable: () => caps.notificationsAvailable,
		notify(title, body, options = {}) {
			calls.push(['notify', title, body, options]);
			notifications.push({ title, body });
			return caps.notificationsAvailable;
		},
		generateToken(bytes = 32) {
			seq += 1;
			return `tok${seq}_${'x'.repeat(8)}_${bytes}`;
		},
		spawnService(name, config) {
			calls.push(['spawnService', name, config]);
			if (opts.failSpawn) return false;
			services.set(name, 'starting');
			if (typeof subscribed.onState === 'function') subscribed.onState(name, 'starting');
			return true;
		},
		stopService(name) {
			calls.push(['stopService', name]);
			services.set(name, 'stopped');
			if (typeof subscribed.onState === 'function') subscribed.onState(name, 'stopped');
			return true;
		},
		restartService(name) {
			calls.push(['restartService', name]);
			return true;
		},
		getServiceState: (name) => services.get(name) || 'stopped',
		listServices: () => [],
		getServiceLogs: (name) => logs.get(name) || [],
		stopAllServices() {
			calls.push(['stopAllServices']);
		},
		subscribeRuntimeServices(handlers = {}) {
			subscribed.onState = typeof handlers.onState === 'function' ? handlers.onState : null;
			subscribed.onHealth = typeof handlers.onHealth === 'function' ? handlers.onHealth : null;
			subscribed.onLog = typeof handlers.onLog === 'function' ? handlers.onLog : null;
			return () => {
				subscribed.onState = null;
				subscribed.onHealth = null;
				subscribed.onLog = null;
			};
		},
		emitState(name, state) {
			services.set(name, state);
			if (typeof subscribed.onState === 'function') subscribed.onState(name, state);
		},
		emitHealth(name, healthy) {
			if (typeof subscribed.onHealth === 'function') subscribed.onHealth(name, healthy);
		},
		emitLog(name, line) {
			if (typeof subscribed.onLog === 'function') subscribed.onLog(name, line);
		}
	};
	return rt;
}

function seedManifest(rt, extra = {}) {
	rt.seedFile(rt.paths.runtimeManifestFile, JSON.stringify({ version: '0.1.0', hub: { program: 'bin/trellis', args: [] }, ...extra }));
}

function stripJsoncComments(raw) {
	return raw.replace(/^\s*\/\/.*$/gm, '');
}

test('horizon runtime bootstrap: clean install starts loopback hub with keychain key + launch token', () => {
	const rt = createFakeRuntime();
	seedManifest(rt);
	const ctrl = bootstrapLocalRuntime({ runtime: rt });

	assert.equal(ctrl.skipped, false);
	assert.equal(ctrl.ok, true);
	assert.deepEqual(ctrl.errors, []);
	assert.equal(ctrl.openOnboarding, true);
	assert.equal(ctrl.getSnapshot().available, true);
	assert.equal(ctrl.getSnapshot().platform, 'linux');
	assert.equal(ctrl.getSnapshot().keychainBackend, 'file');
	assert.equal(ctrl.getSnapshot().notificationsAvailable, true);
	assert.equal(ctrl.getSnapshot().onboarded, false);
	assert.equal(ctrl.getSnapshot().hubUrl, 'http://127.0.0.1:4310');
	assert.equal(ctrl.getSnapshot().state, 'starting');
	assert.equal(ctrl.getSnapshot().binary, '/opt/turtle/runtime/bin/trellis');
	assert.equal(ctrl.getSnapshot().binarySource, 'manifest');

	// Dirs are created owner-only (0700).
	for (const dir of [rt.paths.configDir, rt.paths.dataDir, rt.paths.stateDir, rt.paths.runtimeDir, rt.paths.logDir, rt.paths.hubDir]) {
		assert.equal(rt.dirs.get(dir), RUNTIME_DIR_MODE, `ensured ${dir}`);
	}

	// Client config persists hub location + credentialRef only (0600).
	const clientFile = rt.files.get(rt.paths.clientConfigFile);
	assert.ok(clientFile, 'client.json written');
	assert.equal(clientFile.mode, RUNTIME_FILE_MODE);
	const clientConfig = JSON.parse(clientFile.content);
	assert.equal(clientConfig.onboarded, false);
	assert.equal(clientConfig.runtime.hubUrl, 'http://127.0.0.1:4310');
	assert.equal(clientConfig.runtime.port, 4310);
	assert.equal(clientConfig.runtime.adminKeyCredentialRef, ADMIN_KEY_CREDENTIAL_REF);
	assert.equal(clientConfig.runtime.hubDir, rt.paths.hubDir);
	assert.equal(clientConfig.runtime.hubConfigFile, rt.paths.hubConfigFile);

	// Hub config is 0600 with minted admin key and jwt secret.
	const hubFile = rt.files.get(rt.paths.hubConfigFile);
	assert.ok(hubFile, 'hub .trellis-db.json written');
	assert.equal(hubFile.mode, RUNTIME_FILE_MODE);
	const hubConfig = JSON.parse(hubFile.content);
	assert.equal(hubConfig.mode, 'local');
	assert.equal(hubConfig.dbPath, rt.paths.hubDir);
	assert.equal(hubConfig.port, 4310);
	assert.equal(hubConfig.multiTenant, false);
	assert.ok(hubConfig.apiKey.length > 8);
	assert.ok(hubConfig.jwtSecret.length > 8);
	assert.notEqual(hubConfig.apiKey, hubConfig.jwtSecret);

	// Admin key is mirrored into the OS keychain; client.json never holds it.
	assert.equal(rt.keychain.get(`${KEYCHAIN_SERVICE}/${ADMIN_KEY_SECRET_NAME}`), hubConfig.apiKey);
	const clientText = clientFile.content;
	assert.equal(clientText.includes(hubConfig.apiKey), false);
	assert.equal(clientText.includes(hubConfig.jwtSecret), false);

	// Per-launch token is minted fresh and written 0600.
	const tokenFile = rt.files.get(rt.paths.launchTokenFile);
	assert.ok(tokenFile, 'launch token written');
	assert.equal(tokenFile.mode, RUNTIME_FILE_MODE);
	const launchToken = tokenFile.content.trim();
	assert.ok(launchToken.length > 8);
	assert.equal(tokenFile.content.endsWith('\n'), true);
	assert.equal(clientText.includes(launchToken), false, 'launch token is per-launch only');

	// Hub service is spawned bound to loopback with health checks and supervision.
	const spawn = rt.calls.find((c) => c[0] === 'spawnService');
	assert.ok(spawn, 'spawnService called');
	assert.equal(spawn[1], 'hub');
	const svc = spawn[2];
	assert.equal(svc.program, '/opt/turtle/runtime/bin/trellis');
	assert.deepEqual(svc.args, ['db', 'serve', '--host', '127.0.0.1', '--port', '4310', '--config-dir', rt.paths.hubDir]);
	assert.equal(svc.cwd, rt.paths.hubDir);
	assert.equal(svc.healthUrl, 'http://127.0.0.1:4310/health');
	assert.equal(svc.env.TURTLE_LAUNCH_TOKEN, launchToken);
	assert.equal(svc.env.TRELLIS_HUB_DIR, rt.paths.hubDir);
	assert.equal(svc.env.TURTLE_HUB_CONFIG, rt.paths.hubConfigFile);
	assert.equal(svc.maxRestarts, -1);
	assert.equal(svc.autoRestart, true);
	assert.equal(svc.stopTimeoutMs, 3000);

	// App connects with hub URL + keychain admin key.
	assert.deepEqual(ctrl.getConnectConfig(), {
		url: 'http://127.0.0.1:4310',
		apiKey: hubConfig.apiKey,
		profile: 'default'
	});
	assert.equal(ctrl.getHub().binary.version, '0.1.0');
	assert.equal(ctrl.getHub().binary.source, 'manifest');

	// Service events flow to subscribers; other service names are ignored.
	const events = [];
	const off = ctrl.subscribe((ev) => events.push(ev));
	rt.emitState('other', 'running');
	rt.emitState('hub', 'running');
	rt.emitHealth('hub', true);
	rt.emitHealth('other', true);
	rt.emitLog('hub', 'listening on 127.0.0.1:4310');
	rt.emitLog('other', 'noise');
	assert.deepEqual(events, [
		{ type: 'state', name: 'hub', state: 'running' },
		{ type: 'health', name: 'hub', healthy: true },
		{ type: 'log', name: 'hub', line: 'listening on 127.0.0.1:4310' }
	]);
	assert.equal(ctrl.getSnapshot().state, 'running');
	assert.equal(ctrl.getSnapshot().healthy, true);
	assert.deepEqual(ctrl.getLogs(), ['listening on 127.0.0.1:4310']);
	off();
	rt.emitState('hub', 'stopped');
	assert.equal(events.length, 3);

	ctrl.stop();
	assert.equal(rt.services.get('hub'), 'stopped');
	assert.equal(rt.subscribed.onState, null);
	assert.equal(ctrl.getSnapshot().state, 'stopped');
	assert.equal(ctrl.getSnapshot().healthy, false);
});

test('horizon runtime bootstrap: restart reuses admin key and persists onboarding across launches', () => {
	const rt = createFakeRuntime();
	seedManifest(rt);
	const first = bootstrapLocalRuntime({ runtime: rt });
	const firstHub = JSON.parse(rt.files.get(rt.paths.hubConfigFile).content);
	const firstLaunchToken = rt.files.get(rt.paths.launchTokenFile).content.trim();

	const answers = {
		ownerName: 'Ada Lovelace',
		draftTo: 'ada@example.com',
		focusAreas: 'Work: hubs, graph; Home: garden',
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
		pairingTicket: 'pair-ticket-xyz'
	};
	const events = [];
	first.subscribe((ev) => events.push(ev));
	const res = first.completeOnboarding(answers, { now: '2027-01-02T01:00:00.000Z' });
	assert.equal(res.ok, true, JSON.stringify(res.errors));
	assert.equal(res.wroteSources, true);
	assert.equal(res.wrotePrompt, true);
	assert.equal(res.ticketStored, true);
	assert.equal(res.notified, true);
	assert.equal(res.hubUrl, 'http://127.0.0.1:4310');
	assert.equal(events.some((ev) => ev.type === 'onboarding' && ev.result.ok), true);

	const sourcesFile = rt.files.get(rt.paths.sourcesFile);
	assert.ok(sourcesFile, 'sources.jsonc written');
	assert.equal(sourcesFile.mode, RUNTIME_FILE_MODE);
	assert.ok(sourcesFile.content.split('\n')[1].trim().startsWith('//'), 'JSONC header preserved');
	const sources = JSON.parse(stripJsoncComments(sourcesFile.content));
	assert.equal(sources.ownerName, 'Ada Lovelace');
	assert.equal(sources.draftTo, 'ada@example.com');
	assert.equal(sources.llmCommand, 'ollama');
	assert.equal(sources.llmModel, 'qwen3');
	assert.deepEqual(sources.focusAreas, [
		{ name: 'Work', keywords: ['hubs', 'graph'] },
		{ name: 'Home', keywords: ['garden'] }
	]);
	assert.deepEqual(sources.pinnedRepos, ['~/repos/ui', '~/repos/turtleos']);
	assert.deepEqual(sources.mutedSenders, ['noreply@medium.com', 'newsletter@', 'marketing@', 'digest-noreply@', 'notifications@github.com']);
	assert.deepEqual(sources.llmArgs, []);

	const promptFile = rt.files.get(rt.paths.promptFile);
	assert.ok(promptFile, 'prompt.md created');
	assert.equal(promptFile.mode, RUNTIME_FILE_MODE);
	assert.equal(promptFile.content, PROMPT_TEMPLATE);
	assert.ok(promptFile.content.includes('{{owner}}'));

	const client = JSON.parse(rt.files.get(rt.paths.clientConfigFile).content);
	assert.equal(client.onboarded, true);
	assert.equal(client.onboardingCompletedAt, '2027-01-02T01:00:00.000Z');
	assert.equal(client.profile.ownerName, 'Ada Lovelace');
	assert.equal(client.llm.command, 'ollama');
	assert.equal(client.roots.briefsDir, '/data/briefs');
	assert.deepEqual(client.connectors, { mail: true, calendar: false, repos: true, notes: false });
	assert.equal(client.pairing.host, 'peer.example:4310');
	assert.equal(client.pairing.ticketRef, PAIRING_TICKET_CREDENTIAL_REF);
	assert.equal(rt.keychain.get(`${KEYCHAIN_SERVICE}/${PAIRING_TICKET_SECRET_NAME}`), 'pair-ticket-xyz');
	assert.equal(JSON.stringify(client).includes('pair-ticket-xyz'), false);
	assert.equal(JSON.stringify(client).includes(firstHub.apiKey), false);
	assert.equal(JSON.stringify(client).includes(firstHub.jwtSecret), false);
	assert.equal(JSON.stringify(client).includes('tok'), false);
	for (const dir of ['/data/briefs', '/data/notes', '~/repos']) {
		assert.equal(rt.dirs.get(dir), RUNTIME_DIR_MODE, `ensured onboarding root ${dir}`);
	}
	assert.equal(rt.notifications.length, 1);
	assert.equal(rt.notifications[0].title, 'TurtleOS is ready');
	assert.ok(rt.notifications[0].body.includes('http://127.0.0.1:4310'));

	// A second complete keeps an existing prompt.md and updates sources.jsonc.
	rt.seedFile(rt.paths.promptFile, 'custom prompt', RUNTIME_FILE_MODE);
	const second = first.completeOnboarding({ ownerName: 'Ada II' }, { now: '2027-01-02T02:00:00.000Z' });
	assert.equal(second.ok, true, JSON.stringify(second.errors));
	assert.equal(second.wrotePrompt, false);
	assert.equal(rt.files.get(rt.paths.promptFile).content, 'custom prompt');
	const sources2 = JSON.parse(stripJsoncComments(rt.files.get(rt.paths.sourcesFile).content));
	assert.equal(sources2.ownerName, 'Ada II');
	assert.deepEqual(sources2.pinnedRepos, ['~/repos/ui', '~/repos/turtleos'], 'previous answers kept');
	const client2 = JSON.parse(rt.files.get(rt.paths.clientConfigFile).content);
	assert.equal(client2.pairing.ticketRef, PAIRING_TICKET_CREDENTIAL_REF, 'existing ticket ref kept');
	assert.equal(first.getConfig().profile.ownerName, 'Ada II');

	// Clearing pairing removes the keychain secret and the ref.
	const cleared = first.completeOnboarding({}, { clearPairingTicket: true, now: '2027-01-02T03:00:00.000Z' });
	assert.equal(cleared.ok, true);
	assert.equal(first.getConfig().pairing.ticketRef, '');
	assert.equal(rt.keychain.has(`${KEYCHAIN_SERVICE}/${PAIRING_TICKET_SECRET_NAME}`), false);

	// Next launch loads persisted settings, reuses the admin key, rotates the launch token.
	const spawnCountBefore = rt.calls.filter((c) => c[0] === 'spawnService').length;
	const clientWritesBefore = rt.calls.filter((c) => c[0] === 'writeRuntimeFile' && c[1] === rt.paths.clientConfigFile).length;
	const hub = bootstrapLocalRuntime({ runtime: rt });
	assert.equal(hub.openOnboarding, false);
	assert.equal(hub.getSnapshot().onboarded, true);
	assert.equal(hub.getConfig().profile.ownerName, 'Ada II');
	const hubConfig2 = JSON.parse(rt.files.get(rt.paths.hubConfigFile).content);
	assert.equal(hubConfig2.apiKey, firstHub.apiKey, 'admin key reused');
	assert.equal(hubConfig2.jwtSecret, firstHub.jwtSecret, 'jwt secret reused');
	assert.equal(rt.keychain.get(`${KEYCHAIN_SERVICE}/${ADMIN_KEY_SECRET_NAME}`), firstHub.apiKey);
	const launchToken2 = rt.files.get(rt.paths.launchTokenFile).content.trim();
	assert.notEqual(launchToken2, firstLaunchToken, 'per-launch token rotates');
	const spawns = rt.calls.filter((c) => c[0] === 'spawnService');
	assert.equal(spawns.length, spawnCountBefore + 1);
	assert.equal(spawns[spawns.length - 1][2].env.TURTLE_LAUNCH_TOKEN, launchToken2);
	const clientWritesAfter = rt.calls.filter((c) => c[0] === 'writeRuntimeFile' && c[1] === rt.paths.clientConfigFile).length;
	assert.equal(clientWritesAfter, clientWritesBefore, 'unchanged client config is not rewritten');
	assert.equal(loadClientConfig(rt, rt.paths).config.profile.ownerName, 'Ada II');
});

test('horizon runtime bootstrap: existing hub config seeds the keychain and keeps its port', () => {
	const rt = createFakeRuntime();
	seedManifest(rt);
	rt.seedFile(
		rt.paths.hubConfigFile,
		JSON.stringify({ mode: 'local', dbPath: '/legacy/db', port: 4321, multiTenant: false, apiKey: 'legacy-key', jwtSecret: 'legacy-jwt' }),
		RUNTIME_FILE_MODE
	);
	const ctrl = bootstrapLocalRuntime({ runtime: rt });
	assert.equal(ctrl.ok, true, JSON.stringify(ctrl.errors));
	assert.equal(ctrl.openOnboarding, true);
	assert.equal(rt.keychain.get(`${KEYCHAIN_SERVICE}/${ADMIN_KEY_SECRET_NAME}`), 'legacy-key');
	const hubConfig = JSON.parse(rt.files.get(rt.paths.hubConfigFile).content);
	assert.equal(hubConfig.apiKey, 'legacy-key');
	assert.equal(hubConfig.jwtSecret, 'legacy-jwt');
	assert.equal(hubConfig.port, 4321);
	assert.equal(hubConfig.dbPath, '/legacy/db');
	const spawn = rt.calls.find((c) => c[0] === 'spawnService');
	assert.deepEqual(spawn[2].args.slice(-4), ['--port', '4321', '--config-dir', rt.paths.hubDir]);
	assert.equal(spawn[2].healthUrl, 'http://127.0.0.1:4321/health');
	const client = JSON.parse(rt.files.get(rt.paths.clientConfigFile).content);
	assert.equal(client.runtime.port, 4321);
	assert.equal(client.runtime.hubUrl, 'http://127.0.0.1:4321');
	assert.deepEqual(ctrl.getConnectConfig(), { url: 'http://127.0.0.1:4321', apiKey: 'legacy-key', profile: 'default' });
	// fresh launch token still minted
	const tokenFile = rt.files.get(rt.paths.launchTokenFile);
	assert.equal(tokenFile.mode, RUNTIME_FILE_MODE);
	assert.equal(tokenFile.content.trim().length > 8, true);
});

test('horizon runtime bootstrap: absent runtime reports absent, never touches platform or spawns', () => {
	const paths = { ...fakePaths('/home/tester'), available: false, platform: 'web' };
	const rt = createFakeRuntime({ available: false, platform: 'web', paths });
	const ctrl = bootstrapLocalRuntime({ runtime: rt });
	assert.equal(ctrl.skipped, true);
	assert.equal(ctrl.ok, true);
	assert.equal(ctrl.reason, 'runtime-unavailable');
	assert.equal(ctrl.openOnboarding, false);
	assert.equal(ctrl.getConnectConfig(), null);
	const snap = ctrl.getSnapshot();
	assert.equal(snap.available, false);
	assert.equal(snap.platform, 'web');
	assert.equal(snap.keychainBackend, 'none');
	assert.equal(snap.notificationsAvailable, false);
	assert.equal(snap.state, 'unavailable');
	assert.equal(snap.onboarded, false);
	assert.equal(snap.hubUrl, '');
	const done = ctrl.completeOnboarding({ ownerName: 'Ada' });
	assert.equal(done.ok, false);
	assert.equal(done.error, 'runtime-unavailable');
	const events = [];
	const off = ctrl.subscribe((ev) => events.push(ev));
	off();
	ctrl.stop();
	assert.deepEqual(events, []);
	assert.deepEqual(rt.calls, []);
	assert.equal(rt.files.size, 0);
	assert.equal(rt.keychain.size, 0);
});

test('horizon runtime bootstrap: missing binary and spawn failure are surfaced safely', () => {
	const rt = createFakeRuntime();
	const ctrl = bootstrapLocalRuntime({ runtime: rt });
	assert.equal(ctrl.skipped, false);
	assert.equal(ctrl.ok, false);
	assert.equal(ctrl.openOnboarding, true);
	assert.ok(ctrl.errors.indexOf('runtime binary not found') !== -1);
	assert.equal(ctrl.getSnapshot().lastError, 'runtime binary not found');
	assert.equal(ctrl.getHub().binary, null);
	assert.equal(ctrl.getHub().state, 'stopped');
	assert.equal(ctrl.getConnectConfig() !== null, true, 'admin key still available for manual connect');
	assert.equal(rt.calls.some((c) => c[0] === 'spawnService'), false, 'no service spawned without binary');
	const client = JSON.parse(rt.files.get(rt.paths.clientConfigFile).content);
	assert.equal(client.runtime.hubUrl, 'http://127.0.0.1:4310');
	assert.equal(client.runtime.adminKeyCredentialRef, ADMIN_KEY_CREDENTIAL_REF);

	const failing = createFakeRuntime({ failSpawn: true });
	seedManifest(failing);
	const failedCtrl = bootstrapLocalRuntime({ runtime: failing });
	assert.equal(failedCtrl.ok, false);
	assert.ok(failedCtrl.errors.indexOf('cannot start local hub service') !== -1);
	assert.equal(failedCtrl.getHub().state, 'failed');
	// Keychain write failure is reported but the hub still has its 0600 config key.
	const noKeychain = createFakeRuntime({ failKeychainWrite: true });
	seedManifest(noKeychain);
	const noKcCtrl = bootstrapLocalRuntime({ runtime: noKeychain });
	assert.ok(noKcCtrl.errors.indexOf('cannot store hub admin key in keychain') !== -1);
	const hubConfig = JSON.parse(noKeychain.files.get(noKeychain.paths.hubConfigFile).content);
	assert.ok(hubConfig.apiKey.length > 8);
	assert.equal(noKcCtrl.getConnectConfig().apiKey, hubConfig.apiKey);
});

test('horizon runtime bootstrap: onboarding bypass flags and env', () => {
	const rt = createFakeRuntime();
	assert.equal(onboardingEnabled(rt), true);
	assert.equal(onboardingEnabled(rt, { launchArgs: ['--no-onboarding'] }), false);
	assert.equal(onboardingEnabled(rt, { launchArgs: ['--foo'] }), true);
	assert.equal(onboardingEnabled(rt, { qmlTestRunner: true }), false);
	rt.env.TURTLE_ONBOARDING = 'off';
	assert.equal(onboardingEnabled(rt), false);
	rt.env.TURTLE_ONBOARDING = 'OFF';
	assert.equal(onboardingEnabled(rt), false);
	rt.env.TURTLE_ONBOARDING = '1';
	assert.equal(onboardingEnabled(rt), true);
});
