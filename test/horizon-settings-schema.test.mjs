import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_SECTIONS, SETTINGS_SCHEMA, SETTINGS_BRAND, defaultSettings, schemaKeySet } from '../examples/horizon/settings-schema.js';

test('horizon settings schema: canonical sections, brand, defaults, platform flags', () => {
  assert.equal(SETTINGS_BRAND.name, 'TurtleOS Desktop');
  assert.equal(SETTINGS_BRAND.version, '0.0.1');
  assert.deepEqual(SETTINGS_SECTIONS.map((s) => s.label), [
    'Workspace', 'Layout', 'Tabs', 'Focus & hover', 'Theme & wallpaper', 'Motion', 'Shell', 'Workspace dots', 'Shortcuts'
  ]);
  const keys = schemaKeySet();
  for (const key of ['themePresetId', 'surfaceMaterial', 'glassBlur', 'baseBackdrop', 'shortcutOverrides', 'collapseInactiveTabs', 'tabGeometryMs', 'groupSwitchMs', 'tabCurve', 'hoverMs']) {
    assert.ok(keys.has(key), key);
  }
  const d = defaultSettings();
  assert.equal(d.surfaceMaterial, 'solid');
  assert.equal(d.themePresetId, 'darkmatter');
  assert.equal(d.tabGeometryMs, 300);
  assert.equal(d.groupSwitchMs, 450);
  assert.equal(d.tabCurve, 'softEaseOut');
  assert.equal(d.hoverMs, 140);
  assert.deepEqual(d.shortcutOverrides, {});
  const platform = SETTINGS_SCHEMA.filter((s) => s.platformOnly).map((s) => s.key);
  assert.deepEqual(platform, ['reload', 'devtools', 'browserZoom']);
});
