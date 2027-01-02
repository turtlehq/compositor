// App-facing composition of the embedded TurtleOS runtime (TRL-482).
//
// Wraps bootstrapLocalRuntime with:
//   - a qmltestrunner guard so QML test suites never touch native paths,
//     keychain, notifications or spawn services
//   - Trellis Hub connection wiring (admin key stays in memory; client.json
//     keeps only `credentialRef`)
//   - a pure `describeRuntimeStatus` view-model for SettingsDialog
//
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

import { answersFromClientConfig } from './client-config.js'
import { bootstrapLocalRuntime, onboardingEnabled } from './bootstrap.js'
import { createPlatformRuntime } from './platform-runtime.js'

function isPlainObject(value) {
	return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function hasMethod(obj, name) {
	return Boolean(obj && typeof obj[name] === 'function')
}

/**
 * Compose the local runtime bootstrap, onboarding gate and Trellis Hub
 * connection. Returns a controller consumed by App.svelte.
 */
export function createAppRuntime(opts = {}) {
	const qmlTestRunner = Boolean(opts.qmlTestRunner)
	// Under qmltestrunner keep the native bridge untouched (no QML object,
	// filesystem writes or process spawns); report an unavailable desktop
	// runtime so the UI does not claim to be the web companion.
	const unavailableDesktop = {
		getRuntimeCapabilities: () => ({
			available: false,
			platform: 'native',
			keychainBackend: 'none',
			notificationsAvailable: false,
			paths: {}
		})
	}
	const runtime = qmlTestRunner ? unavailableDesktop : opts.runtime || createPlatformRuntime()
	const launchArgs = Array.isArray(opts.launchArgs) ? opts.launchArgs : []
	const trellis = opts.trellis || null
	const controller = bootstrapLocalRuntime({ ...opts, runtime })
	const onboardingAllowed = onboardingEnabled(runtime, { launchArgs, qmlTestRunner })
	const openOnboarding = Boolean(onboardingAllowed && controller.openOnboarding && !controller.skipped)

	function getSnapshot() {
		return controller.getSnapshot()
	}

	function getAnswers() {
		return answersFromClientConfig(controller.getConfig())
	}

	function connectTrellis() {
		if (!trellis) return { ok: false, error: 'no trellis controller' }
		const cfg = controller.getConnectConfig()
		if (!cfg) return { ok: false, error: 'no local hub connection' }
		const res = trellis.connect(cfg, { persist: false })
		const ok = Boolean(res && res.ok)
		if (ok && hasMethod(trellis, 'pull')) {
			try {
				const pulled = trellis.pull()
				if (pulled && typeof pulled.catch === 'function') pulled.catch(() => {})
			} catch {}
		}
		return res || { ok: false, error: 'cannot connect to local hub' }
	}

	if (!controller.skipped) connectTrellis()

	function completeOnboarding(answers = {}, extra = {}) {
		const result = controller.completeOnboarding(answers, extra)
		if (!controller.skipped) connectTrellis()
		return result
	}

	return {
		controller,
		runtime,
		skipped: Boolean(controller.skipped),
		onboardingAllowed,
		openOnboarding,
		getSnapshot,
		getAnswers,
		getConfig: () => controller.getConfig(),
		getHub: () => controller.getHub(),
		getConnectConfig: () => controller.getConnectConfig(),
		getLogs: () => controller.getLogs(),
		connectTrellis,
		subscribe(fn) {
			if (typeof fn !== 'function') return () => {}
			return controller.subscribe(() => fn(getSnapshot()))
		},
		completeOnboarding,
		stop: () => controller.stop()
	}
}

/** Pure view-model for SettingsDialog's TurtleOS runtime block. */
export function describeRuntimeStatus(snapshot) {
	const snap = isPlainObject(snapshot) ? snapshot : {}
	if (!snap.available) {
		const platform = typeof snap.platform === 'string' && snap.platform ? snap.platform : 'web'
		return {
			available: false,
			onboarded: false,
			stateLabel: 'unavailable',
			title: 'TurtleOS runtime',
			description:
				platform === 'web'
					? 'Web companion preview — the local hub, OS keychain, notifications and onboarding live in the desktop app.'
					: 'Embedded runtime unavailable in this build. Desktop installs bundle the local TurtleOS runtime.',
			buttonLabel: 'Desktop only',
			buttonEnabled: false
		}
	}
	const state = typeof snap.state === 'string' && snap.state ? snap.state : 'stopped'
	const healthy = Boolean(snap.healthy)
	const stateLabel = healthy ? 'healthy' : state
	const hub =
		typeof snap.hubUrl === 'string' && snap.hubUrl
			? snap.hubUrl
			: snap.port
				? `http://127.0.0.1:${snap.port}`
				: ''
	let summary = ''
	if (healthy) summary = `Local hub healthy at ${hub || 'loopback'}`
	else if (typeof snap.lastError === 'string' && snap.lastError) summary = snap.lastError
	else summary = `Local hub ${state}${hub ? ` at ${hub}` : ''}`
	const parts = [summary]
	if (typeof snap.keychainBackend === 'string' && snap.keychainBackend && snap.keychainBackend !== 'none') {
		parts.push(`keychain: ${snap.keychainBackend}`)
	}
	if (snap.notificationsAvailable) parts.push('notifications on')
	const onboarded = snap.onboarded === true
	return {
		available: true,
		onboarded,
		stateLabel,
		title: 'TurtleOS runtime',
		description: parts.join(' · '),
		buttonLabel: onboarded ? 'Edit onboarding' : 'Finish setup',
		buttonEnabled: true
	}
}
