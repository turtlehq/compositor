// Pure contract for the local runtime seam behind `#platform` (TRL-482).
// The native bridge is the QML `Runtime` object from `SvelteQml.Runtime`
// (native/runtime); tests inject a plain object with the same methods and
// signal properties (`{ connect(fn), disconnect(fn) }`). The web runtime has
// no bridge and every capability reports absent.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

export const RUNTIME_DIR_MODE = 448; // 0o700
export const RUNTIME_FILE_MODE = 384; // 0o600
export const KEYCHAIN_SERVICE = 'turtle';

export const RUNTIME_PATH_KEYS = [
	'available',
	'platform',
	'home',
	'dataDir',
	'configDir',
	'stateDir',
	'cacheDir',
	'runtimeDir',
	'logDir',
	'hubDir',
	'briefsDir',
	'notesDir',
	'reposDir',
	'sourcesFile',
	'promptFile',
	'clientConfigFile',
	'hubConfigFile',
	'secretFile',
	'launchTokenFile',
	'appDir',
	'runtimeBundleDir',
	'runtimeManifestFile'
];

/** The paths object when the runtime seam is absent (browser / no native plugin). */
export function absentRuntimePaths(platform = 'web') {
	const out = {};
	for (const key of RUNTIME_PATH_KEYS) out[key] = '';
	out.available = false;
	out.platform = platform;
	return out;
}

function normalizePaths(raw, platform, available) {
	const out = absentRuntimePaths(platform);
	if (raw && typeof raw === 'object') {
		for (const key of RUNTIME_PATH_KEYS) {
			if (key === 'available' || key === 'platform') continue;
			const value = raw[key];
			if (typeof value === 'string') out[key] = value;
		}
		if (typeof raw.platform === 'string' && raw.platform) out.platform = raw.platform;
	}
	out.available = Boolean(available);
	return out;
}

function prop(obj, key, fallback) {
	if (!obj) return fallback;
	try {
		const value = obj[key];
		return value === undefined || value === null ? fallback : value;
	} catch {
		return fallback;
	}
}

function toList(value) {
	if (Array.isArray(value)) return value.slice();
	if (value && typeof value.length === 'number') {
		const out = [];
		for (let i = 0; i < value.length; i++) out.push(value[i]);
		return out;
	}
	return [];
}

/**
 * Wrap a native runtime bridge (or null) in the `#platform` runtime API.
 * Methods never throw when the bridge is absent; they return absent values.
 */
export function createRuntimeApi(bridge = null, opts = {}) {
	const platform = prop(bridge, 'platform', 'web');
	const available = Boolean(bridge);
	const absentPlatform = opts.absentPlatform || (available ? platform || 'native' : 'web');

	function resolvePaths(overrides = {}) {
		if (!bridge) return absentRuntimePaths(absentPlatform);
		let raw = null;
		try {
			raw = typeof bridge.resolvePaths === 'function' ? bridge.resolvePaths(overrides || {}) : null;
		} catch {
			raw = null;
		}
		return normalizePaths(raw, platform, available);
	}

	function getCapabilities() {
		return {
			available,
			platform: resolvePaths().platform,
			keychainBackend: available ? String(prop(bridge, 'keychainBackend', 'file')) : 'none',
			notificationsAvailable: available ? Boolean(prop(bridge, 'notificationsAvailable', false)) : false,
			paths: resolvePaths()
		};
	}

	return {
		getCapabilities,
		resolvePaths,
		ensureDir(path, mode = RUNTIME_DIR_MODE) {
			if (!bridge || typeof bridge.ensureDir !== 'function') return false;
			try {
				return Boolean(bridge.ensureDir(String(path ?? ''), mode));
			} catch {
				return false;
			}
		},
		writeFile(path, data, mode = RUNTIME_FILE_MODE) {
			if (!bridge || typeof bridge.writeFile !== 'function') return false;
			try {
				return Boolean(bridge.writeFile(String(path ?? ''), String(data ?? ''), mode));
			} catch {
				return false;
			}
		},
		readFile(path) {
			if (!bridge || typeof bridge.readFile !== 'function') return '';
			try {
				const value = bridge.readFile(String(path ?? ''));
				return value === undefined || value === null ? '' : String(value);
			} catch {
				return '';
			}
		},
		fileExists(path) {
			if (!bridge || typeof bridge.fileExists !== 'function') return false;
			try {
				return Boolean(bridge.fileExists(String(path ?? '')));
			} catch {
				return false;
			}
		},
		removeFile(path) {
			if (!bridge || typeof bridge.removeFile !== 'function') return false;
			try {
				return Boolean(bridge.removeFile(String(path ?? '')));
			} catch {
				return false;
			}
		},
		fileMode(path) {
			if (!bridge || typeof bridge.fileMode !== 'function') return '';
			try {
				const value = bridge.fileMode(String(path ?? ''));
				return value === undefined || value === null ? '' : String(value);
			} catch {
				return '';
			}
		},
		keychainBackend() {
			return available ? String(prop(bridge, 'keychainBackend', 'file')) : 'none';
		},
		keychainRead(service, name) {
			if (!bridge || typeof bridge.keychainRead !== 'function') return '';
			try {
				const value = bridge.keychainRead(String(service ?? ''), String(name ?? ''));
				return value === undefined || value === null ? '' : String(value);
			} catch {
				return '';
			}
		},
		keychainWrite(service, name, value) {
			if (!bridge || typeof bridge.keychainWrite !== 'function') return false;
			try {
				return Boolean(bridge.keychainWrite(String(service ?? ''), String(name ?? ''), String(value ?? '')));
			} catch {
				return false;
			}
		},
		keychainRemove(service, name) {
			if (!bridge || typeof bridge.keychainRemove !== 'function') return false;
			try {
				return Boolean(bridge.keychainRemove(String(service ?? ''), String(name ?? '')));
			} catch {
				return false;
			}
		},
		notificationsAvailable() {
			return available ? Boolean(prop(bridge, 'notificationsAvailable', false)) : false;
		},
		notify(title, body, options = {}) {
			if (!bridge || typeof bridge.notify !== 'function') return false;
			try {
				return Boolean(bridge.notify(String(title ?? ''), String(body ?? ''), options || {}));
			} catch {
				return false;
			}
		},
		generateToken(bytes = 32) {
			if (!bridge || typeof bridge.generateToken !== 'function') return '';
			try {
				const value = bridge.generateToken(bytes);
				return value === undefined || value === null ? '' : String(value);
			} catch {
				return '';
			}
		},
		env(name) {
			if (!bridge || typeof bridge.env !== 'function') return '';
			try {
				const value = bridge.env(String(name ?? ''));
				return value === undefined || value === null ? '' : String(value);
			} catch {
				return '';
			}
		},
		spawnService(name, config) {
			if (!bridge || typeof bridge.spawnService !== 'function') return false;
			try {
				return Boolean(bridge.spawnService(String(name ?? ''), config || {}));
			} catch {
				return false;
			}
		},
		stopService(name) {
			if (!bridge || typeof bridge.stopService !== 'function') return false;
			try {
				return Boolean(bridge.stopService(String(name ?? '')));
			} catch {
				return false;
			}
		},
		restartService(name) {
			if (!bridge || typeof bridge.restartService !== 'function') return false;
			try {
				return Boolean(bridge.restartService(String(name ?? '')));
			} catch {
				return false;
			}
		},
		serviceState(name) {
			if (!bridge || typeof bridge.serviceState !== 'function') return '';
			try {
				const value = bridge.serviceState(String(name ?? ''));
				return value === undefined || value === null ? '' : String(value);
			} catch {
				return '';
			}
		},
		services() {
			if (!bridge || typeof bridge.services !== 'function') return [];
			try {
				return toList(bridge.services());
			} catch {
				return [];
			}
		},
		serviceLogs(name) {
			if (!bridge || typeof bridge.serviceLogs !== 'function') return [];
			try {
				return toList(bridge.serviceLogs(String(name ?? '')));
			} catch {
				return [];
			}
		},
		stopAllServices() {
			if (!bridge || typeof bridge.stopAllServices !== 'function') return;
			try {
				bridge.stopAllServices();
			} catch {}
		},
		subscribe(handlers = {}) {
			if (!bridge) return () => {};
			const cleanup = [];
			const hook = (signalName, callback) => {
				if (typeof callback !== 'function') return;
				let signal;
				try {
					signal = bridge[signalName];
				} catch {
					return;
				}
				if (!signal || typeof signal.connect !== 'function') return;
				try {
					signal.connect(callback);
					cleanup.push(() => {
						try {
							if (typeof signal.disconnect === 'function') signal.disconnect(callback);
						} catch {}
					});
				} catch {}
			};
			const onState = handlers.onState;
			const onHealth = handlers.onHealth;
			const onLog = handlers.onLog;
			hook('serviceStateChanged', typeof onState === 'function' ? (name, state) => onState(String(name ?? ''), String(state ?? '')) : null);
			hook('serviceHealthChanged', typeof onHealth === 'function' ? (name, healthy) => onHealth(String(name ?? ''), Boolean(healthy)) : null);
			hook('serviceLog', typeof onLog === 'function' ? (name, line) => onLog(String(name ?? ''), String(line ?? '')) : null);
			return () => {
				while (cleanup.length > 0) {
					const fn = cleanup.pop();
					fn();
				}
			};
		},
		lastError() {
			if (!bridge || typeof bridge.lastError !== 'function') return '';
			try {
				return String(bridge.lastError() ?? '');
			} catch {
				return '';
			}
		}
	};
}
