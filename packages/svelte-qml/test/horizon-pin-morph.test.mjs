import test from 'node:test';
import assert from 'node:assert/strict';
import { pinTargetRect, samplePinMorph } from '../../../apps/compositor/src/motion/pin-morph.js';

test('horizon pin morph: target rects and sampled interpolation', () => {
  const ws = { w: 1000, h: 600 };
  const dock = pinTargetRect('dock', ws);
  const modal = pinTargetRect('modal', ws);
  const win = pinTargetRect('window', ws);
  assert.equal(dock.x + dock.w, 994);
  assert.equal(modal.w, 750);
  assert.equal(win.w, 320);
  const start = samplePinMorph(dock, modal, 0, 0.5, 0);
  const end = samplePinMorph(dock, modal, 0, 0.5, 1);
  assert.deepEqual({ ...start, progress: 0, tintMix: 0 }, { ...dock, scrim: 0, progress: 0, tintMix: 0 });
  assert.equal(end.x, modal.x);
  assert.equal(end.scrim, 0.5);
  const mid = samplePinMorph(dock, modal, 0, 0.5, 0.5);
  assert.ok(mid.x < Math.max(dock.x, modal.x) && mid.x > Math.min(dock.x, modal.x));
  assert.ok(mid.scrim > 0 && mid.scrim < 0.5);
});
