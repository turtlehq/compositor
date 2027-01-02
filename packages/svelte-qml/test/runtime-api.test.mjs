import test from 'node:test';
import assert from 'node:assert/strict';
import {
	absentRuntimePaths,
	createRuntimeApi,
	KEYCHAIN_SERVICE,
	RUNTIME_DIR_MODE,
	RUNTIME_FILE_MODE,
	RUNTIME_PATH_KEYS
} from '../src/runtime-api.js';
import * as platform from '../src/platform.js';
import * as webPlatform from '../src/platform-web.js';

function signalDouble() {
	const handlers = [];
	return {
		handlers,
		connect(fn) {
			handlers.push(fn);
		},
		disconnect(fn) {
			const i = handlers.indexOf(fn);
			if (i >= 0) handlers.splice(i, 1);
		},
		emit(...args) {
			for (const fn of handlers.slice()) fn(...args);
		}
	};
}

function fakeBridge() {
	const calls = [];
	return {
		calls,
		available: true,
		platform: 'linux',
		keychainBackend: 'libsecret',
		notificationsAvailable: true,
		serviceStateChanged: signalDouble(),
		serviceHealthChanged: signalDouble(),
		serviceLog: signalDouble(),
		resolvePaths(overrides) {
			calls.push(['resolvePaths', overrides]);
			return {
				available: true,
				platform: 'linux',
				home: overrides.HOME || '/home/tester',
				configDir: '/home/tester/.config/today',
				hubDir: '/home/tester/.local/share/trellis/hub',
				sourcesFile: '/home/tester/.config/today/sources.jsonc'
			};
		},
		ensureDir(path, mode) {
			calls.push(['ensureDir', path, mode]);
			return true;
		},
		writeFile(path, data, mode) {
			calls.push(['writeFile', path, data, mode]);
			return true;
		},
		readFile(path) {
			calls.push(['readFile', path]);
			return 'stored:' + path;
		},
		fileExists(path) {
			calls.push(['fileExists', path]);
			return path === '/exists';
		},
		removeFile(path) {
			calls.push(['removeFile', path]);
			return true;
		},
		fileMode(path) {
			calls.push(['fileMode', path]);
			return '600';
		},
		keychainRead(service, name) {
			calls.push(['keychainRead', service, name]);
			return service === 'turtle' && name === 'admin-key' ? 'secret-value' : '';
		},
		keychainWrite(service, name, value) {
			calls.push(['keychainWrite', service, name, value]);
			return true;
		},
		keychainRemove(service, name) {
			calls.push(['keychainRemove', service, name]);
			return true;
		},
		notify(title, body, options) {
			calls.push(['notify', title, body, options]);
			return true;
		},
		generateToken(bytes) {
			calls.push(['generateToken', bytes]);
			return 'tok_' + bytes;
		},
		env(name) {
			calls.push(['env', name]);
			return name === 'TURTLE_ONBOARDING' ? 'off' : '';
		},
		spawnService(name, config) {
			calls.push(['spawnService', name, config]);
			return true;
		},
		stopService(name) {
			calls.push(['stopService', name]);
			return true;
		},
		restartService(name) {
			calls.push(['restartService', name]);
			return true;
		},
		serviceState(name) {
			calls.push(['serviceState', name]);
			return name === 'hub' ? 'running' : '';
		},
		services() {
			calls.push(['services']);
			return [{ name: 'hub', state: 'running', healthy: true, pid: 42 }];
		},
		serviceLogs(name) {
			calls.push(['serviceLogs', name]);
			return ['line one', 'line two'];
		},
		stopAllServices() {
			calls.push(['stopAllServices']);
		},
		lastError() {
			return '';
		}
	};
}

test('runtime-api: absent bridge reports no capabilities and never throws', () => {
	const api = createRuntimeApi(null);
	const caps = api.getCapabilities();
	assert.equal(caps.available, false);
	assert.equal(caps.platform, 'web');
	assert.equal(caps.keychainBackend, 'none');
	assert.equal(caps.notificationsAvailable, false);
	assert.equal(caps.paths.available, false);
	for (const key of RUNTIME_PATH_KEYS) assert.ok(key in caps.paths, key);

	assert.deepEqual(api.resolvePaths({ HOME: '/x' }), absentRuntimePaths('web'));
	assert.equal(api.ensureDir('/tmp/x'), false);
	assert.equal(api.writeFile('/tmp/x', 'data'), false);
	assert.equal(api.readFile('/tmp/x'), '');
	assert.equal(api.fileExists('/tmp/x'), false);
	assert.equal(api.removeFile('/tmp/x'), false);
	assert.equal(api.fileMode('/tmp/x'), '');
	assert.equal(api.keychainBackend(), 'none');
	assert.equal(api.keychainRead('turtle', 'k'), '');
	assert.equal(api.keychainWrite('turtle', 'k', 'v'), false);
	assert.equal(api.keychainRemove('turtle', 'k'), false);
	assert.equal(api.notificationsAvailable(), false);
	assert.equal(api.notify('title', 'body'), false);
	assert.equal(api.generateToken(), '');
	assert.equal(api.spawnService('hub', {}), false);
	assert.equal(api.stopService('hub'), false);
	assert.equal(api.restartService('hub'), false);
	assert.equal(api.serviceState('hub'), '');
	assert.deepEqual(api.services(), []);
	assert.deepEqual(api.serviceLogs('hub'), []);
	assert.doesNotThrow(() => api.stopAllServices());
	const stop = api.subscribe({ onState() {}, onHealth() {}, onLog() {} });
	assert.equal(typeof stop, 'function');
	assert.doesNotThrow(stop);
	assert.equal(api.lastError(), '');
});

test('runtime-api: bridge calls pass through with safe defaults', () => {
	const bridge = fakeBridge();
	const api = createRuntimeApi(bridge);
	const caps = api.getCapabilities();
	assert.equal(caps.available, true);
	assert.equal(caps.platform, 'linux');
	assert.equal(caps.keychainBackend, 'libsecret');
	assert.equal(caps.notificationsAvailable, true);
	assert.equal(caps.paths.home, '/home/tester');

	bridge.calls.length = 0;
	const paths = api.resolvePaths({ HOME: '/srv/home' });
	assert.equal(paths.available, true);
	assert.equal(paths.home, '/srv/home');
	assert.equal(paths.hubDir, '/home/tester/.local/share/trellis/hub');
	assert.equal(paths.logDir, '', 'unknown fields default empty');
	assert.deepEqual(bridge.calls[0], ['resolvePaths', { HOME: '/srv/home' }]);

	assert.equal(api.ensureDir('/data/run'), true);
	assert.deepEqual(bridge.calls.at(-1), ['ensureDir', '/data/run', RUNTIME_DIR_MODE]);
	assert.equal(api.writeFile('/data/config.json', '{"a":1}'), true);
	assert.deepEqual(bridge.calls.at(-1), ['writeFile', '/data/config.json', '{"a":1}', RUNTIME_FILE_MODE]);
	assert.equal(api.readFile('/data/config.json'), 'stored:/data/config.json');
	assert.equal(api.fileExists('/exists'), true);
	assert.equal(api.fileExists('/missing'), false);
	assert.equal(api.removeFile('/data/config.json'), true);
	assert.equal(api.fileMode('/data/config.json'), '600');

	assert.equal(api.keychainRead(KEYCHAIN_SERVICE, 'admin-key'), 'secret-value');
	assert.equal(api.keychainWrite(KEYCHAIN_SERVICE, 'admin-key', 'new-secret'), true);
	assert.deepEqual(bridge.calls.at(-1), ['keychainWrite', 'turtle', 'admin-key', 'new-secret']);
	assert.equal(api.keychainRemove(KEYCHAIN_SERVICE, 'admin-key'), true);
	assert.equal(api.notificationsAvailable(), true);
	assert.equal(api.notify('Horizon', 'Ready', { urgency: 'low' }), true);
	assert.deepEqual(bridge.calls.at(-1), ['notify', 'Horizon', 'Ready', { urgency: 'low' }]);
	assert.equal(api.generateToken(), 'tok_32');
	assert.equal(api.generateToken(16), 'tok_16');

	const config = { program: '/bin/trellis', args: ['db', 'serve'] };
	assert.equal(api.spawnService('hub', config), true);
	assert.deepEqual(bridge.calls.at(-1), ['spawnService', 'hub', config]);
	assert.equal(api.stopService('hub'), true);
	assert.equal(api.restartService('hub'), true);
	assert.equal(api.serviceState('hub'), 'running');
	assert.equal(api.serviceState('other'), '');
	assert.deepEqual(api.services(), [{ name: 'hub', state: 'running', healthy: true, pid: 42 }]);
	assert.deepEqual(api.serviceLogs('hub'), ['line one', 'line two']);
	api.stopAllServices();
	assert.deepEqual(bridge.calls.at(-1), ['stopAllServices']);
});

test('runtime-api: signal subscriptions forward state, health and logs and detach', () => {
	const bridge = fakeBridge();
	const api = createRuntimeApi(bridge);
	const seen = [];
	const stop = api.subscribe({
		onState: (name, state) => seen.push(['state', name, state]),
		onHealth: (name, healthy) => seen.push(['health', name, healthy]),
		onLog: (name, line) => seen.push(['log', name, line])
	});
	assert.equal(bridge.serviceStateChanged.handlers.length, 1);
	assert.equal(bridge.serviceHealthChanged.handlers.length, 1);
	assert.equal(bridge.serviceLog.handlers.length, 1);

	bridge.serviceStateChanged.emit('hub', 'running');
	bridge.serviceHealthChanged.emit('hub', 1);
	bridge.serviceLog.emit('hub', 'listening on 127.0.0.1:4310');
	assert.deepEqual(seen, [
		['state', 'hub', 'running'],
		['health', 'hub', true],
		['log', 'hub', 'listening on 127.0.0.1:4310']
	]);

	stop();
	assert.equal(bridge.serviceStateChanged.handlers.length, 0);
	assert.equal(bridge.serviceHealthChanged.handlers.length, 0);
	assert.equal(bridge.serviceLog.handlers.length, 0);
	bridge.serviceStateChanged.emit('hub', 'stopped');
	assert.equal(seen.length, 3);

	const stopPartial = api.subscribe({ onLog: () => {} });
	assert.equal(bridge.serviceStateChanged.handlers.length, 0);
	assert.equal(bridge.serviceLog.handlers.length, 1);
	stopPartial();
	assert.equal(bridge.serviceLog.handlers.length, 0);
	assert.doesNotThrow(() => api.subscribe());
});

test('runtime-api: #platform exports the whole runtime surface on both targets', () => {
	const names = [
		'getRuntimeCapabilities',
		'getRuntimePaths',
		'ensureRuntimeDir',
		'runtimeFileExists',
		'readRuntimeFile',
		'writeRuntimeFile',
		'removeRuntimeFile',
		'getRuntimeFileMode',
		'getKeychainBackend',
		'keychainRead',
		'keychainWrite',
		'keychainRemove',
		'notificationsAvailable',
		'notify',
		'generateToken',
		'getRuntimeEnv',
		'spawnService',
		'stopService',
		'restartService',
		'getServiceState',
		'listServices',
		'getServiceLogs',
		'stopAllServices',
		'subscribeRuntimeServices'
	];
	for (const name of names) {
		assert.equal(typeof platform[name], 'function', `qml platform.${name}`);
		assert.equal(typeof webPlatform[name], 'function', `web platform.${name}`);
	}
	assert.deepEqual(Object.keys(webPlatform).sort(), Object.keys(platform).sort());

	// In Node the QML target has no Qt bridge and the web target is absent; both report absent safely.
	const qmlCaps = platform.getRuntimeCapabilities();
	assert.equal(qmlCaps.available, false);
	assert.equal(qmlCaps.platform, 'web');
	assert.equal(platform.getRuntimePaths().available, false);
	assert.equal(platform.ensureRuntimeDir('/tmp/x'), false);
	assert.equal(platform.writeRuntimeFile('/tmp/x', 'x'), false);
	assert.equal(platform.readRuntimeFile('/tmp/x'), '');
	assert.equal(platform.runtimeFileExists('/tmp/x'), false);
	assert.equal(platform.removeRuntimeFile('/tmp/x'), false);
	assert.equal(platform.getRuntimeFileMode('/tmp/x'), '');
	assert.equal(platform.getKeychainBackend(), 'none');
	assert.equal(platform.keychainRead('turtle', 'k'), '');
	assert.equal(platform.keychainWrite('turtle', 'k', 'v'), false);
	assert.equal(platform.keychainRemove('turtle', 'k'), false);
	assert.equal(platform.notificationsAvailable(), false);
	assert.equal(platform.notify('t', 'b'), false);
	assert.equal(platform.generateToken(), '');
	assert.equal(platform.getRuntimeEnv('TURTLE_ONBOARDING'), '');
	assert.equal(platform.spawnService('hub', {}), false);
	assert.equal(platform.stopService('hub'), false);
	assert.equal(platform.restartService('hub'), false);
	assert.equal(platform.getServiceState('hub'), '');
	assert.deepEqual(platform.listServices(), []);
	assert.deepEqual(platform.getServiceLogs('hub'), []);
	assert.doesNotThrow(() => platform.stopAllServices());
	const stop = platform.subscribeRuntimeServices({ onState() {} });
	assert.equal(typeof stop, 'function');
	stop();

	const webCaps = webPlatform.getRuntimeCapabilities();
	assert.equal(webCaps.available, false);
	assert.equal(webCaps.platform, 'web');
	assert.equal(webPlatform.getRuntimePaths().platform, 'web');
	assert.equal(webPlatform.generateToken(), '');
	assert.equal(webPlatform.getRuntimeEnv('TURTLE_ONBOARDING'), '');
});
