// Reusable in-memory runtime seam fixture for Node tests (TRL-482).
import { KEYCHAIN_SERVICE, RUNTIME_DIR_MODE, RUNTIME_FILE_MODE } from '../src/runtime-api.js';

export function fakeRuntimePaths(root = '/home/tester') {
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

export function createRuntimeFixture(opts = {}) {
	const paths = opts.paths || fakeRuntimePaths(opts.root);
	const available = opts.available !== false;
	const platform = opts.platform || (available ? paths.platform || 'linux' : 'web');
	const files = new Map();
	const dirs = new Map();
	const keychain = new Map();
	const calls = [];
	const env = { ...(opts.env || {}) };
	const services = new Map();
	const subscribed = { onState: null, onHealth: null, onLog: null };
	let seq = 0;
	const caps = {
		available,
		platform,
		keychainBackend: available ? opts.keychainBackend || 'file' : 'none',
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
		subscribed,
		seedFile(path, content, mode = RUNTIME_FILE_MODE) {
			files.set(path, { content: String(content), mode });
			return rt;
		},
		seedManifest() {
			rt.seedFile(
				paths.runtimeManifestFile,
				JSON.stringify({ version: '0.1.0', hub: { program: 'bin/trellis', args: [] } })
			);
			return rt;
		},
		getRuntimeCapabilities: () => caps,
		getRuntimePaths: (overrides = {}) => ({ ...paths, ...overrides }),
		getRuntimeEnv: (name) => env[name] || '',
		ensureRuntimeDir(path, mode = RUNTIME_DIR_MODE) {
			calls.push(['ensureRuntimeDir', path, mode]);
			dirs.set(path, mode);
			return true;
		},
		writeRuntimeFile(path, data, mode = RUNTIME_FILE_MODE) {
			calls.push(['writeRuntimeFile', path, String(data), mode]);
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
			return caps.notificationsAvailable;
		},
		generateToken(bytes = 32) {
			seq += 1;
			return `tok${seq}_${'x'.repeat(8)}_${bytes}`;
		},
		spawnService(name, config) {
			calls.push(['spawnService', name, config]);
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
		getServiceLogs: () => [],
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
		}
	};
	return rt;
}

export function fakeKeychainKey(rt, name) {
	return rt.keychain.get(`${KEYCHAIN_SERVICE}/${name}`) || '';
}
