import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { defaultExtraSettings, normalizeExtraSettings, loadExtraSettings, saveExtraSettings, resetExtraSettings } from '../examples/horizon/settings-extra.js';

function memStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

test('horizon settings extra: defaults, legacy migration, persistence, reset', () => {
  const d = defaultExtraSettings();
  assert.equal(d.dimOtherPanes, true);
  assert.equal(d.clockPosition, 'trailing');
  assert.equal(d.tabGeometryMs, 300);
  assert.equal(d.groupSwitchMs, 450);
  assert.equal(d.tabCurve, 'softEaseOut');
  assert.equal(d.hoverMs, 140);
  assert.equal(d.themePresetId, 'system');
  assert.equal(d.wallpaperId, 'mountain');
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
  assert.equal(obj.themePresetId, 'system');
  assert.equal(obj.shortcutFilter, '');
  assert.deepEqual(obj.cssVars, {});

  const withVars = normalizeExtraSettings({ cssVars: { '--hl-accent': '#ff8800', nope: 'x', '--hl-fg': 12 } });
  assert.deepEqual(withVars.cssVars, { '--hl-accent': '#ff8800', '--hl-fg': '12' });
  const s2 = memStorage();
  saveExtraSettings({ ...withVars }, s2);
  assert.deepEqual(loadExtraSettings(s2).cssVars, { '--hl-accent': '#ff8800', '--hl-fg': '12' });
});

test('horizon settings schema mirror stays in sync with horizon-layout', () => {
  const local = readFileSync(new URL('../examples/horizon/settings-schema.js', import.meta.url), 'utf8');
  const mirror = process.env.HORIZON_LAYOUT_SCHEMA ?? join(homedir(), 'turtle/lab/sandbox/horizon/horizon-layout/src/lib/settingsSchema.js');
  if (existsSync(mirror)) assert.equal(readFileSync(mirror, 'utf8'), local);
});
