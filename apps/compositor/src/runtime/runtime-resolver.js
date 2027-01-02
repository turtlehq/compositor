// Locate the bundled TurtleOS runtime binary and build the local hub service
// config (TRL-482). Resolution order:
//   1. TURTLE_RUNTIME_BIN env override (dev / tests)
//   2. manifest at `paths.runtimeManifestFile` (shipped bundle)
//   3. existing local install / bundle candidates
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

import { HUB_HOST } from './client-config.js'

export const HUB_SERVICE_NAME = 'hub'
export const RUNTIME_BIN_ENV = 'TURTLE_RUNTIME_BIN'
export const RUNTIME_MANIFEST_ENV = 'TURTLE_RUNTIME_MANIFEST'

function isPlainObject(value) {
	return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function str(value) {
	return typeof value === 'string' ? value : ''
}

function hasPathSeparator(program) {
	return program.indexOf('/') !== -1 || program.indexOf('\\') !== -1
}

function isAbsoluteProgram(program) {
	if (program.startsWith('/') || program.startsWith('\\\\')) return true
	return /^[A-Za-z]:[\\/]/.test(program)
}

function cleanJoin(base, leaf) {
	if (!base) return leaf
	const left = base.replace(/[\\/]+$/, '')
	if (!left) return leaf
	return `${left}/${leaf}`
}

function stripDotSlash(program) {
	if (program.startsWith('./')) return program.slice(2)
	if (program.startsWith('.\\')) return program.slice(2)
	return program
}

/** Parse a bundle manifest into `{ version, program, args }` or null. */
export function parseRuntimeManifest(raw) {
	if (!isPlainObject(raw)) return null
	const hub = isPlainObject(raw.hub) ? raw.hub : null
	let program = ''
	let args = []
	if (hub) {
		if (typeof hub.program === 'string') program = hub.program.trim()
		if (Array.isArray(hub.args)) {
			for (let i = 0; i < hub.args.length; i++) {
				if (typeof hub.args[i] === 'string') args.push(hub.args[i])
			}
		}
	}
	if (!program && typeof raw.bin === 'string') program = raw.bin.trim()
	if (!program) return null
	return {
		version: str(raw.version),
		program,
		args,
		platform: str(raw.platform),
		arch: str(raw.arch)
	}
}

/** Candidate binary paths for an existing local install or a layout without a manifest. */
export function runtimeBinaryCandidates(paths = {}) {
	const out = []
	const names = paths.platform === 'windows' ? ['trellis.exe', 'trellis'] : ['trellis']
	const bases = []
	if (paths.home) bases.push(cleanJoin(paths.home, '.local/share/trellis/runtime/bin'))
	if (paths.dataDir) bases.push(cleanJoin(paths.dataDir, 'runtime/bin'))
	if (paths.runtimeBundleDir) bases.push(cleanJoin(paths.runtimeBundleDir, 'bin'))
	for (let i = 0; i < bases.length; i++) {
		for (let j = 0; j < names.length; j++) {
			const candidate = cleanJoin(bases[i], names[j])
			if (out.indexOf(candidate) === -1) out.push(candidate)
		}
	}
	return out
}

function apiEnv(runtime, name) {
	if (!runtime || typeof runtime.getRuntimeEnv !== 'function') return ''
	try {
		return str(runtime.getRuntimeEnv(name)).trim()
	} catch {
		return ''
	}
}

/**
 * Resolve the runtime program to spawn.
 * Returns `{ program, args, source: 'env'|'manifest'|'candidate', version? }` or null.
 */
export function resolveRuntimeBinary({ runtime, paths = {} } = {}) {
	const override = apiEnv(runtime, RUNTIME_BIN_ENV)
	if (override) {
		return { program: override, args: [], source: 'env', version: '' }
	}
	const manifestFile = str(paths.runtimeManifestFile)
	const bundleDir = str(paths.runtimeBundleDir)
	if (manifestFile && runtime && typeof runtime.runtimeFileExists === 'function' && runtime.runtimeFileExists(manifestFile)) {
		let parsed = null
		try {
			const raw = runtime.readRuntimeFile(manifestFile)
			if (raw) parsed = parseRuntimeManifest(JSON.parse(raw))
		} catch {
			parsed = null
		}
		if (parsed) {
			let program = parsed.program
			if (hasPathSeparator(program) && !isAbsoluteProgram(program)) {
				program = cleanJoin(bundleDir, stripDotSlash(program))
			}
			return {
				program,
				args: parsed.args.slice(),
				source: 'manifest',
				version: parsed.version,
				manifestFile
			}
		}
	}
	const candidates = runtimeBinaryCandidates(paths)
	for (let i = 0; i < candidates.length; i++) {
		if (runtime && typeof runtime.runtimeFileExists === 'function' && runtime.runtimeFileExists(candidates[i])) {
			return { program: candidates[i], args: [], source: 'candidate', version: '' }
		}
	}
	return null
}

/** ServiceSupervisor config for the local Trellis hub bound to loopback. */
export function buildHubServiceConfig({ binary, paths = {}, port, launchToken = '' } = {}) {
	const args = (Array.isArray(binary?.args) ? binary.args : []).concat([
		'db',
		'serve',
		'--host',
		HUB_HOST,
		'--port',
		String(port),
		'--config-dir',
		str(paths.hubDir)
	])
	return {
		program: str(binary?.program),
		args,
		env: {
			TURTLE_LAUNCH_TOKEN: String(launchToken || ''),
			TURTLE_HUB_CONFIG: str(paths.hubConfigFile),
			TRELLIS_HUB_DIR: str(paths.hubDir),
			NO_COLOR: '1'
		},
		cwd: str(paths.hubDir),
		healthUrl: `http://${HUB_HOST}:${port}/health`,
		healthIntervalMs: 500,
		healthTimeoutMs: 1500,
		restartDelayMs: 1000,
		maxRestartDelayMs: 15000,
		maxRestarts: -1,
		autoRestart: true,
		stopTimeoutMs: 3000
	}
}
