import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { defaultExtraSettings, normalizeExtraSettings, loadExtraSettings, saveExtraSettings, resetExtraSettings } from '../../../apps/compositor/src/settings/settings-extra.js';

function memStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

test('horizon settings extra: defaults, legacy migration, persistence, reset', () => {
  const d = defaultExtraSettings();
  assert.equal(d.dimOtherPanes, true);
  assert.equal(d.clockPosition, 'trailing');
  assert.equal(d.tabGeometryMs, 450);
  assert.equal(d.tabCurve, 'softEaseOut');
  assert.equal(d.slideCurve, 'outExpo');
  assert.equal(d.hoverMs, 140);
  assert.equal(d.themePresetId, 'turtle');
  assert.equal(d.leftSidebarWidth, 260);
  assert.equal(d.rightSidebarWidth, 260);
  assert.equal(d.railPosition, 'left');
  assert.equal(d.mirrorSidebarsWithRail, true);
  assert.equal(d.wallpaperId, 'black');
  assert.equal(d.shortcutFilter, '');
  assert.deepEqual(d.cssVars, {});
  const legacy = memStorage({ 'horizon:extra-settings': JSON.stringify({ clockPos: 'center', showLogo: true, barStyle: 'dots', shortcuts: { 'tab.new': { modifier: 'alt', key: ' ' } } }) });
  const loaded = loadExtraSettings(legacy);
  assert.equal(loaded.clockPosition, 'center');
  assert.equal(loaded.showTopBarLogo, true);
  assert.equal(loaded.workspaceBarStyle, 'dots');
  assert.ok(loaded.shortcutOverrides['tab.new']);
  assert.ok(legacy.getItem('horizon-settings-extra:v1'), 'migrates legacy key to v1');
  const s = memStorage();
  const changed = { ...loaded, showLeftSidebar: true };
  saveExtraSettings(changed, s);
  assert.equal(loadExtraSettings(s).showLeftSidebar, true);
  const obj = { ...changed, cssVars: { '--hl-accent': '#ff8800', invalid: 'red' } };
  resetExtraSettings(obj);
  assert.equal(obj.showLeftSidebar, false);
  assert.equal(obj.themePresetId, 'turtle');
  assert.equal(obj.shortcutFilter, '');
  assert.deepEqual(obj.cssVars, {});

  const withVars = normalizeExtraSettings({ cssVars: { '--hl-accent': '#ff8800', nope: 'x', '--hl-fg': 12 } });
  assert.deepEqual(withVars.cssVars, { '--hl-accent': '#ff8800', '--hl-fg': '12' });
  const clamped = normalizeExtraSettings({ leftSidebarWidth: 999, rightSidebarWidth: 20 });
  assert.equal(clamped.leftSidebarWidth, 560);
  assert.equal(clamped.rightSidebarWidth, 180);
  const motion = normalizeExtraSettings({
    tabGeometryMs: 5000,
    hoverMs: -10,
    tabCurve: 'bogus',
    slideCurve: 'easeOutQuint'
  });
  assert.equal(normalizeExtraSettings({ tabCurve: 'tab', slideCurve: 'layout' }).tabCurve, 'snappy');
  assert.equal(normalizeExtraSettings({ tabCurve: 'tab', slideCurve: 'layout' }).slideCurve, 'outExpo');
  assert.equal(motion.tabGeometryMs, 900);
  assert.equal(motion.hoverMs, 0);
  assert.equal(motion.tabCurve, 'softEaseOut');
  assert.equal(motion.slideCurve, 'easeOutQuint');
  const s2 = memStorage();
  saveExtraSettings({ ...withVars, railPosition: 'right', mirrorSidebarsWithRail: false }, s2);
  const loaded2 = loadExtraSettings(s2);
  assert.deepEqual(loaded2.cssVars, { '--hl-accent': '#ff8800', '--hl-fg': '12' });
  assert.equal(loaded2.railPosition, 'right');
  assert.equal(loaded2.mirrorSidebarsWithRail, false);
  assert.equal(normalizeExtraSettings({}).mirrorSidebarsWithRail, true);
});

test('horizon settings schema mirror stays in sync with horizon-layout', () => {
  const local = readFileSync(new URL('../../../apps/compositor/src/settings/settings-schema.js', import.meta.url), 'utf8');
  const mirror = process.env.HORIZON_LAYOUT_SCHEMA ?? join(homedir(), 'turtle/lab/sandbox/horizon/horizon-layout/src/lib/settingsSchema.js');
  if (existsSync(mirror)) assert.equal(readFileSync(mirror, 'utf8'), local);
});
