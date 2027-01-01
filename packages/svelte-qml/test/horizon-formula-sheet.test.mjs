import test from 'node:test';
import assert from 'node:assert/strict';
import { cubicBezier } from '../../../apps/compositor/src/motion/scroll-motion.js';
import {
  curveByName,
  easeOutCirc,
  outExpo,
  snappy,
  softEaseOut
} from '../../../apps/compositor/src/motion/group-motion.js';
import { sampleWheelScroll } from '../../../apps/compositor/src/motion/scroll-motion.js';
import { easeOutExpo as pinEaseOutExpo, easePinMorph, samplePinMorph } from '../../../apps/compositor/src/motion/pin-morph.js';
import { easeLayout, easeOutExpo, easeTab } from '../../../apps/compositor/src/motion/formula-sheet.js';
import { resolveTabMotion } from '../../../apps/compositor/src/motion/tab-motion.js';
import {
  CURVE_DEFAULTS,
  STORAGE_KEY,
  readSheet,
  reloadFormulaSheetFromStorage,
  resetFormulaSheetForTests,
  resetFormulas,
  sampleNamedCurve,
  setFormula
} from '../../../apps/compositor/src/motion/formula-sheet.js';

const SAMPLE_TS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

function almostEqual(a, b, eps = 1e-9) {
  assert.ok(Math.abs(a - b) <= eps, `${a} != ${b} (eps ${eps})`);
}

function legacyEaseOutCirc(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return Math.sqrt(1 - (t - 1) * (t - 1));
}

function legacyEaseOutExpo(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(2, -10 * t);
}

function legacyPinMorph(t) {
  const x = Math.max(0, Math.min(1, t));
  return Math.max(0, Math.min(1, 1 - Math.pow(1 - x, 4)));
}

test.beforeEach(() => {
  resetFormulaSheetForTests();
});

test('curve registry defaults match previous Horizon samples within 1e-9', () => {
  const snappyBezier = cubicBezier(0.2, 0, 0, 1);
  const outExpoBezier = cubicBezier(0.16, 1, 0.3, 1);
  const softBezier = cubicBezier(0.25, 1, 0.5, 1);
  const wheelBezier = cubicBezier(0.42, 0, 0.58, 1);
  for (const t of SAMPLE_TS) {
    almostEqual(snappy(t), snappyBezier(t));
    almostEqual(outExpo(t), outExpoBezier(t));
    almostEqual(softEaseOut(t), softBezier(t));
    almostEqual(curveByName('tab')(t), snappyBezier(t));
    almostEqual(curveByName('easeTab')(t), snappyBezier(t));
    almostEqual(curveByName('layout')(t), outExpoBezier(t));
    almostEqual(curveByName('easeLayout')(t), outExpoBezier(t));
    almostEqual(curveByName('expo')(t), outExpoBezier(t));
    almostEqual(curveByName('easeOutQuint')(t), cubicBezier(0.23, 1, 0.32, 1)(t));
    almostEqual(curveByName('easeInOutCubic')(t), cubicBezier(0.65, 0.05, 0.36, 1)(t));
    almostEqual(curveByName('quick')(t), cubicBezier(0.15, 0, 0.1, 1)(t));
    almostEqual(easeOutCirc(t), legacyEaseOutCirc(t));
    almostEqual(easeTab(t), snappyBezier(Math.max(0, Math.min(1, t))));
    almostEqual(easeLayout(t), outExpoBezier(Math.max(0, Math.min(1, t))));
    almostEqual(easeOutExpo(t), legacyEaseOutExpo(t));
    almostEqual(pinEaseOutExpo(t), legacyEaseOutExpo(t));
    almostEqual(easePinMorph(t), legacyPinMorph(t));
    const wheel = sampleWheelScroll({ from: 0, to: 100, elapsedMs: t * 160, durationMs: 160 });
    almostEqual(wheel.progress, wheelBezier(t));
  }
});

test('aliases stay valid and unknown names fall back to snappy', () => {
  assert.equal(curveByName('nope')(0.5), snappy(0.5));
  assert.equal(curveByName()(0.5), snappy(0.5));
  const sheet = readSheet();
  assert.equal(sheet.ok, true);
  assert.equal(sheet.sheet.aliases.tab, 'snappy');
  assert.equal(sheet.sheet.aliases.easeLayout, 'outExpo');
  assert.equal(sheet.sheet.curves.snappy.expression, CURVE_DEFAULTS.snappy);
});

test('setFormula updates the next curve sample and last-good survives invalid patches', () => {
  const before = snappy(0.5);
  const linear = setFormula('curves.snappy', '$t');
  assert.equal(linear.ok, true);
  assert.equal(linear.revision, 1);
  almostEqual(snappy(0.5), 0.5);
  almostEqual(curveByName('tab')(0.5), 0.5);
  almostEqual(easeTab(0.5), 0.5);
  assert.notEqual(before, 0.5);

  const bad = setFormula('curves.snappy', '$unknown($t)');
  assert.equal(bad.ok, false);
  assert.equal(bad.errors[0].path, 'curves.snappy');
  almostEqual(snappy(0.5), 0.5);

  const brace = setFormula('curves.snappy', '{$t}');
  assert.equal(brace.ok, false);
  almostEqual(snappy(0.5), 0.5);

  const endpoint = setFormula('curves.snappy', '$mul($t, 0.5)');
  assert.equal(endpoint.ok, false);
  almostEqual(snappy(0.5), 0.5);

  const unknown = setFormula('curves.missing', '$t');
  assert.equal(unknown.ok, false);
});

test('tree field override changes resolveTabMotion and reset restores defaults', () => {
  const base = resolveTabMotion('full', { tabGeometryMs: 170, hoverMs: 140, tabCurve: 'snappy' });
  assert.equal(base.durationMs, 170);
  assert.equal(base.hoverMs, 140);

  const patched = setFormula('tree.tabsMove.durationMs', '240');
  assert.equal(patched.ok, true);
  const live = resolveTabMotion('full', { tabGeometryMs: 170, hoverMs: 140, tabCurve: 'snappy' });
  assert.equal(live.durationMs, 240);

  const hover = setFormula('tree.tabs.hoverMs', '40');
  assert.equal(hover.ok, true);
  const hovered = resolveTabMotion('full', { tabGeometryMs: 170, hoverMs: 140, tabCurve: 'snappy' });
  assert.equal(hovered.hoverMs, 40);

  const negative = setFormula('tree.tabsMove.durationMs', '-8');
  assert.equal(negative.ok, false);
  assert.equal(resolveTabMotion('full', { tabGeometryMs: 170, hoverMs: 140 }).durationMs, 240);

  const reset = resetFormulas();
  assert.equal(reset.ok, true);
  const restored = resolveTabMotion('full', { tabGeometryMs: 170, hoverMs: 140, tabCurve: 'snappy' });
  assert.equal(restored.durationMs, 170);
  assert.equal(restored.hoverMs, 140);
  almostEqual(snappy(0.5), cubicBezier(0.2, 0, 0, 1)(0.5));
});

test('formula sheet stays session-only when localStorage is absent', () => {
  assert.equal(globalThis.localStorage, undefined);
  const initial = readSheet();
  assert.equal(initial.sheet.persistence, 'session');
  assert.equal(initial.sheet.storageKey, null);
  const patched = setFormula('curves.snappy', '$t');
  assert.equal(patched.ok, true);
  const after = readSheet();
  assert.equal(after.sheet.persistence, 'session');
  assert.equal(after.sheet.storageKey, null);
  assert.equal(after.sheet.overrides['curves.snappy'], '$t');
});

test('web persistence uses a dedicated localStorage key and discards invalid payloads', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key)
  };
  resetFormulaSheetForTests();
  const patched = setFormula('curves.outExpo', '$t');
  assert.equal(patched.ok, true);
  const sheet = readSheet();
  assert.equal(sheet.sheet.persistence, 'localStorage');
  assert.equal(sheet.sheet.storageKey, STORAGE_KEY);
  assert.equal(store.has(STORAGE_KEY), true);
  assert.equal(store.has('horizon-settings-extra:v1'), false);
  const saved = JSON.parse(store.get(STORAGE_KEY));
  assert.equal(saved.version, 1);
  assert.equal(saved.overrides['curves.outExpo'], '$t');

  store.set(STORAGE_KEY, '{not json');
  reloadFormulaSheetFromStorage();
  almostEqual(sampleNamedCurve('outExpo', 0.5), cubicBezier(0.16, 1, 0.3, 1)(0.5));
  assert.equal(store.has(STORAGE_KEY), false);

  delete globalThis.localStorage;
  resetFormulaSheetForTests();
});
