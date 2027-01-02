import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppRuntime, describeRuntimeStatus } from '../../../apps/compositor/src/runtime/app-runtime.js';
import { createRuntimeFixture, fakeKeychainKey } from './runtime-fixture.mjs';

function createTrellisSpy() {
	const calls = { connect: [], pull: 0 };
	return {
		calls,
		connect(cfg, opts) {
			calls.connect.push({ cfg, opts });
			return { ok: true };
		},
		pull() {
			calls.pull += 1;
			return Promise.resolve({ ok: true });
		}
	};
}

test('horizon app runtime: fresh native launch starts hub, connects trellis and gates onboarding', () => {
	const rt = createRuntimeFixture();
	rt.seedManifest();
	const trellis = createTrellisSpy();
	const appRuntime = createAppRuntime({ runtime: rt, trellis });

	assert.equal(appRuntime.skipped, false);
	assert.equal(appRuntime.openOnboarding, true);
	assert.equal(appRuntime.onboardingAllowed, true);
	const snap = appRuntime.getSnapshot();
	assert.equal(snap.available, true);
	assert.equal(snap.onboarded, false);
	assert.equal(snap.hubUrl, 'http://127.0.0.1:4310');

	// App connects to the local hub with the keychain key but does not persist it.
	assert.equal(trellis.calls.connect.length, 1);
	const conn = trellis.calls.connect[0];
	assert.equal(conn.cfg.url, 'http://127.0.0.1:4310');
	assert.equal(conn.cfg.profile, 'default');
	assert.equal(conn.cfg.apiKey, fakeKeychainKey(rt, 'trellis/admin-key'));
	assert.deepEqual(conn.opts, { persist: false });
	assert.equal(trellis.calls.pull, 1);

	// Runtime events refresh the snapshot passed to subscribers.
	const seen = [];
	const off = appRuntime.subscribe((next) => seen.push(next));
	rt.emitState('hub', 'running');
	rt.emitHealth('hub', true);
	assert.equal(seen.length, 2);
	assert.equal(seen[1].state, 'running');
	assert.equal(seen[1].healthy, true);
	off();

	// Completing onboarding persists config + sources/prompt, stores ticket as a ref, reconnects.
	const result = appRuntime.completeOnboarding({
		ownerName: 'Ada',
		draftTo: 'ada@example.com',
		focusAreas: 'Work: project, client',
		pinnedRepos: 'owner/repo',
		llmCommand: 'claude',
		llmModel: 'claude-sonnet-5-5',
		notifier: 'auto',
		viewer: 'auto',
		connectors: { mail: true, calendar: false, repos: true, notes: false },
		pairingHost: 'turtle.local',
		pairingTicket: 'ticket-123'
	});
	assert.equal(result.ok, true);
	assert.equal(result.onboarded, true);
	assert.equal(result.ticketStored, true);
	assert.equal(fakeKeychainKey(rt, 'pairing/ticket'), 'ticket-123');
	const clientText = rt.files.get(rt.paths.clientConfigFile).content;
	assert.equal(clientText.includes('ticket-123'), false, 'raw ticket never persisted in client.json');
	assert.ok(rt.files.get(rt.paths.sourcesFile).content.includes('"ownerName": "Ada"'));
	assert.equal(trellis.calls.connect.length, 2, 'reconnected after onboarding');
	assert.equal(trellis.calls.pull, 2);
	assert.equal(appRuntime.getSnapshot().onboarded, true);
	assert.equal(appRuntime.getAnswers().ownerName, 'Ada');

	appRuntime.stop();
	assert.equal(rt.services.get('hub'), 'stopped');
});

test('horizon app runtime: qmltestrunner guard never touches native runtime or trellis', () => {
	const rt = createRuntimeFixture();
	rt.seedManifest();
	const trellis = createTrellisSpy();
	const appRuntime = createAppRuntime({ runtime: rt, trellis, qmlTestRunner: true });

	assert.equal(rt.calls.length, 0, 'no native calls under qmltestrunner');
	assert.equal(rt.files.size, 1, 'only the pre-seeded manifest is present');
	assert.equal(appRuntime.skipped, true);
	assert.equal(appRuntime.openOnboarding, false);
	assert.equal(appRuntime.getSnapshot().available, false);
	assert.equal(trellis.calls.connect.length, 0);
	assert.equal(trellis.calls.pull, 0);
	const res = appRuntime.completeOnboarding({ ownerName: 'Ignored' });
	assert.equal(res.ok, false);
	assert.equal(res.error, 'runtime-unavailable');
});

test('horizon app runtime: web/absent runtime stays a companion shell', () => {
	const rt = createRuntimeFixture({ available: false });
	const trellis = createTrellisSpy();
	const appRuntime = createAppRuntime({ runtime: rt, trellis });

	assert.equal(appRuntime.skipped, true);
	assert.equal(appRuntime.openOnboarding, false);
	const snap = appRuntime.getSnapshot();
	assert.equal(snap.available, false);
	assert.equal(snap.platform, 'web');
	assert.equal(snap.keychainBackend, 'none');
	assert.equal(trellis.calls.connect.length, 0);
	const status = describeRuntimeStatus(snap);
	assert.equal(status.available, false);
	assert.equal(status.buttonEnabled, false);
	assert.match(status.description, /Web companion preview/);
});

test('horizon app runtime: onboarding bypass flags/env keep hub running and trellis connected', () => {
	const rt = createRuntimeFixture({ env: { TURTLE_ONBOARDING: 'off' } });
	rt.seedManifest();
	const trellis = createTrellisSpy();
	const appRuntime = createAppRuntime({ runtime: rt, trellis });
	assert.equal(appRuntime.skipped, false);
	assert.equal(appRuntime.onboardingAllowed, false);
	assert.equal(appRuntime.openOnboarding, false);
	assert.equal(trellis.calls.connect.length, 1);

	const rt2 = createRuntimeFixture();
	rt2.seedManifest();
	const trellis2 = createTrellisSpy();
	const appRuntime2 = createAppRuntime({ runtime: rt2, trellis: trellis2, launchArgs: ['--no-onboarding'] });
	assert.equal(appRuntime2.openOnboarding, false);
	assert.equal(trellis2.calls.connect.length, 1);
});

test('horizon app runtime: describeRuntimeStatus summarises hub, keychain and errors', () => {
	const ready = describeRuntimeStatus({
		available: true,
		state: 'running',
		healthy: true,
		hubUrl: 'http://127.0.0.1:4310',
		keychainBackend: 'file',
		notificationsAvailable: true,
		onboarded: true
	});
	assert.equal(ready.available, true);
	assert.equal(ready.stateLabel, 'healthy');
	assert.equal(ready.buttonLabel, 'Edit onboarding');
	assert.equal(ready.buttonEnabled, true);
	assert.match(ready.description, /Local hub healthy at http:\/\/127\.0\.0\.1:4310/);
	assert.match(ready.description, /keychain: file/);
	assert.match(ready.description, /notifications on/);

	const starting = describeRuntimeStatus({
		available: true,
		state: 'backoff',
		healthy: false,
		port: 4310,
		lastError: 'cannot start local hub service',
		onboarded: false
	});
	assert.equal(starting.stateLabel, 'backoff');
	assert.equal(starting.buttonLabel, 'Finish setup');
	assert.equal(starting.description, 'cannot start local hub service');
});
