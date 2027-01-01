import test from 'node:test';
import assert from 'node:assert/strict';
import {
	applySettingsJson,
	snapshotSettings
} from '../../../apps/compositor/src/settings/settings-json.js';

const ICONS = ['layers', 'file', 'terminal', 'folder', 'code'];

const CURRENT = {
	workspaceName: 'design',
	workspaceIcon: 'layers',
	material: 'glass',
	rim: 'hairline',
	motionTier: 'full',
	collapseInactiveTabs: true,
	collapseAllTabs: false,
	themePresetId: 'system',
	wallpaperId: 'mountain'
};

test('snapshotSettings writes the documented JSON shape', () => {
	assert.equal(JSON.parse(snapshotSettings({})).wallpaperId, 'black');
	const out = snapshotSettings({
		workspaceName: 'design',
		workspaceIcon: 'terminal',
		material: 'solid',
		rim: 'lit',
		motionTier: 'reduced',
		collapseInactiveTabs: false,
		themePresetId: 'darkmatter',
		wallpaperId: 'turtle'
	});
	assert.deepEqual(JSON.parse(out), {
		workspace: { name: 'design', icon: 'terminal' },
		material: 'solid',
		rim: 'lit',
		motion: 'reduced',
		collapseInactiveTabs: false,
		hideTabBar: false,
		hideToolbar: false,
		hideStats: false,
		themePresetId: 'darkmatter',
		wallpaperId: 'turtle'
	});
	assert.ok(out.includes('\n  "workspace"'), 'snapshot is pretty printed');
	const withAll = snapshotSettings({ ...CURRENT, collapseAllTabs: true, hideTabBar: true, hideToolbar: true, hideStats: true });
	assert.equal(JSON.parse(withAll).collapseAllTabs, true);
	assert.equal(JSON.parse(withAll).hideTabBar, true);
	assert.equal(JSON.parse(withAll).hideToolbar, true);
	assert.equal(JSON.parse(withAll).hideStats, true);
});

test('applySettingsJson merges valid overrides without mutating current', () => {
	const before = JSON.stringify(CURRENT);
	const res = applySettingsJson(
		JSON.stringify({
			workspace: { name: 'focus', icon: 'terminal' },
			material: 'solid',
			rim: 'lit',
			motion: 'reduced',
			collapseInactiveTabs: false,
			themePresetId: 'darkmatter',
			wallpaperId: 'osaka'
		}),
		CURRENT,
		ICONS
	);
	assert.equal(res.ok, true);
	assert.deepEqual(res.next, {
		...CURRENT,
		workspaceName: 'focus',
		workspaceIcon: 'terminal',
		material: 'solid',
		rim: 'lit',
		motionTier: 'reduced',
		collapseInactiveTabs: false,
		themePresetId: 'darkmatter',
		wallpaperId: 'osaka'
	});
	assert.equal(JSON.stringify(CURRENT), before, 'current is not mutated');
});

test('applySettingsJson accepts partial objects and preserves missing fields', () => {
	const res = applySettingsJson(JSON.stringify({ material: 'solid' }), CURRENT, ICONS);
	assert.equal(res.ok, true);
	assert.equal(res.next.material, 'solid');
	assert.equal(res.next.rim, CURRENT.rim);
	assert.equal(res.next.workspaceName, 'design');
	assert.equal(res.next.motionTier, 'full');
	const hidden = applySettingsJson(JSON.stringify({ hideTabBar: true, hideToolbar: true, hideStats: true }), CURRENT, ICONS);
	assert.equal(hidden.ok, true);
	assert.equal(hidden.next.hideTabBar, true);
	assert.equal(hidden.next.hideToolbar, true);
	assert.equal(hidden.next.hideStats, true);
	const shown = applySettingsJson(JSON.stringify({ hideTabBar: false }), hidden.next, ICONS);
	assert.equal(shown.next.hideTabBar, false);
	assert.equal(shown.next.hideToolbar, true);
	assert.equal(shown.next.hideStats, true);
});

test('applySettingsJson rejects malformed JSON, arrays, and null', () => {
	for (const text of ['{bad', '[]', 'null', '"text"']) {
		const res = applySettingsJson(text, CURRENT, ICONS);
		assert.equal(res.ok, false, text);
		assert.ok(typeof res.error === 'string' && res.error.length > 0, text);
		assert.equal(res.next, undefined, text);
	}
});

test('applySettingsJson validates cssVars overrides and preserves them when omitted', () => {
	const ok = applySettingsJson(JSON.stringify({ cssVars: { '--hl-accent': '#ff8800', '--hl-fg': 12 } }), CURRENT, ICONS);
	assert.equal(ok.ok, true);
	assert.deepEqual(ok.next.cssVars, { '--hl-accent': '#ff8800', '--hl-fg': '12' });
	const preserved = applySettingsJson(JSON.stringify({ material: 'solid' }), ok.next, ICONS);
	assert.deepEqual(preserved.next.cssVars, { '--hl-accent': '#ff8800', '--hl-fg': '12' });
	const current = { ...CURRENT, cssVars: { '--hl-accent': '#ff8800' } };
	assert.equal(JSON.parse(snapshotSettings(current)).cssVars['--hl-accent'], '#ff8800');
	const bad = [
		[{ cssVars: [] }, 'cssVars must be an object'],
		[{ cssVars: null }, 'cssVars must be an object'],
		[{ cssVars: { 'hl-accent': '#fff' } }, 'cssVars keys must be CSS custom properties starting with "--"'],
		[{ cssVars: { '--hl-accent': true } }, 'cssVars values must be strings or numbers'],
		[{ cssVars: { '--hl-accent': '' } }, 'cssVars values must be non-empty and under 160 characters']
	];
	for (const [payload, expected] of bad) {
		const res = applySettingsJson(JSON.stringify(payload), CURRENT, ICONS);
		assert.equal(res.ok, false, JSON.stringify(payload));
		assert.equal(res.error, expected, JSON.stringify(payload));
	}
});

test('applySettingsJson validates every field before returning next', () => {
	const bad = [
		[{ material: 'chrome' }, 'material must be "glass" or "solid"'],
		[{ rim: 'glow' }, 'rim must be "lit" or "hairline"'],
		[{ motion: 'bouncy' }, 'motion must be "full", "reduced", or "none"'],
		[{ collapseInactiveTabs: 'yes' }, 'collapseInactiveTabs must be true or false'],
		[{ collapseAllTabs: 1 }, 'collapseAllTabs must be true or false'],
		[{ hideTabBar: 1 }, 'hideTabBar must be true or false'],
		[{ hideToolbar: 'yes' }, 'hideToolbar must be true or false'],
		[{ themePresetId: 'neon' }, 'themePresetId must be "turtle", "system", or "darkmatter"'],
		[{ wallpaperId: 'nebula' }, 'wallpaperId is not a known wallpaper'],
		[{ workspace: [] }, 'workspace must be an object'],
		[{ workspace: null }, 'workspace must be an object'],
		[{ workspace: { name: 42 } }, 'workspace.name must be a string'],
		[{ workspace: { icon: 'rocket' } }, 'workspace.icon is not a known icon'],
		[{ material: 'solid', workspace: { icon: 'rocket' } }, 'workspace.icon is not a known icon']
	];
	for (const [payload, expected] of bad) {
		const res = applySettingsJson(JSON.stringify(payload), CURRENT, ICONS);
		assert.equal(res.ok, false, JSON.stringify(payload));
		assert.equal(res.error, expected, JSON.stringify(payload));
		assert.equal(res.next, undefined, 'no partial apply on error');
	}
});

test('applySettingsJson validates SETTINGS_SCHEMA keys, aliases, shortcutOverrides, and strict mode', () => {
	const ok = applySettingsJson(
		JSON.stringify({
			surfaceMaterial: 'solid',
			motionTier: 'reduced',
			tabGeometryMs: 240,
			tabCurve: 'tab',
			slideCurve: 'layout',
			hoverMs: 80,
			toolbarH: 30,
			leftSidebarWidth: 320,
			rightSidebarWidth: 280,
			railPosition: 'right',
			mirrorSidebarsWithRail: false,
			dimOtherPanes: false,
			dimHoverOpacity: 0.75,
			clockPosition: 'center',
			workspaceBarStyle: 'dots',
			shortcutOverrides: { 'commandPalette.toggle': 'Mod+K' }
		}),
		CURRENT,
		ICONS,
		{ strict: true }
	);
	assert.equal(ok.ok, true);
	assert.equal(ok.next.material, 'solid');
	assert.equal(ok.next.motionTier, 'reduced');
	assert.equal(ok.next.tabGeometryMs, 240);
	assert.equal(ok.next.tabCurve, 'snappy');
	assert.equal(ok.next.slideCurve, 'outExpo');
	assert.equal(ok.next.railPosition, 'right');
	assert.equal(ok.next.mirrorSidebarsWithRail, false);
	assert.equal(ok.next.shortcutOverrides['commandPalette.toggle'], 'Mod+K');

	assert.equal(
		applySettingsJson(JSON.stringify({ unknownKey: true }), CURRENT, ICONS, { strict: true }).ok,
		false
	);
	assert.equal(
		applySettingsJson(JSON.stringify({ unknownKey: true }), CURRENT, ICONS, { strict: false }).ok,
		true
	);

	for (const payload of [
		{ tabGeometryMs: 5000 },
		{ tabCurve: 'bounce' },
		{ leftSidebarWidth: 50 },
		{ railPosition: 'top' },
		{ dimHoverOpacity: 0.1 },
		{ shortcutOverrides: { 'commandPalette.toggle': 'Mod+G' } },
		{ material: 'solid', tabH: 999 }
	]) {
		const res = applySettingsJson(JSON.stringify(payload), CURRENT, ICONS);
		assert.equal(res.ok, false, JSON.stringify(payload));
		assert.equal(res.next, undefined, 'atomic rollback on schema failure');
	}
});
