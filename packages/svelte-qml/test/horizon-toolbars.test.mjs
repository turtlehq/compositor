import test from 'node:test';
import assert from 'node:assert/strict';
import { activeTabIdForPane, toolbarForPane, toolbarHeightForPane } from '../../../apps/compositor/src/model/toolbars.js';

const p = (tabs, activeTabIndex = 0) => ({ id: 'p', config: { tabs, activeTabIndex } });

test('horizon window toolbar: only opted-in active views reserve height', () => {
  const map = { editor: { field: { text: 'main.svelte' } } };
  assert.equal(activeTabIdForPane(p(['editor', 'notes'])), 'editor');
  assert.equal(toolbarForPane(p(['editor', 'notes']), map).field.text, 'main.svelte');
  assert.equal(toolbarForPane(p(['editor', 'notes'], 1), map), null);
  assert.equal(toolbarHeightForPane(p(['editor', 'notes']), map, 28), 28);
  assert.equal(toolbarHeightForPane(p(['editor', 'notes'], 1), map, 28), 0);
  assert.equal(toolbarHeightForPane(p(['editor']), map, 0), 0);
  assert.equal(toolbarHeightForPane(p(['editor']), {}, 28), 0);
});

test('horizon window toolbar: sidebar-only views still reserve the chrome row', async () => {
  const { hasChromeForPane, sidebarSpecsForPane } = await import('../../../apps/compositor/src/model/toolbars.js');
  const sides = { left: { label: 'Explorer', width: 176 }, right: null };
  const map = { notes: { left: sides.left } };
  const pane = p(['notes']);
  assert.equal(sidebarSpecsForPane(pane, map).left, sides.left);
  assert.equal(sidebarSpecsForPane(pane, map).right, null);
  assert.equal(hasChromeForPane(pane, {}, map), true);
  assert.equal(toolbarHeightForPane(pane, {}, 28, map), 28);
  assert.equal(toolbarHeightForPane(p('other'), {}, 28, map), 0);
  assert.equal(hasChromeForPane(pane, {}, {}), false);
});

test('horizon sidebar layout: cards sit beside content with gaps and animate via progress', async () => {
  const { sidebarLayout, sidebarOpenKey } = await import('../../../apps/compositor/src/model/toolbars.js');
  const well = { x: 10, y: 20, w: 500, h: 300 };
  const left = { width: 176 };
  const right = { width: 164 };

  const both = sidebarLayout(well, { left, right }, 6);
  assert.deepEqual(both.leftRect, { x: 10, y: 20, w: 176, h: 300 });
  assert.deepEqual(both.rightRect, { x: 10 + 500 - 164, y: 20, w: 164, h: 300 });
  assert.equal(both.content.x, 10 + 176 + 6);
  assert.equal(both.content.w, 500 - 176 - 6 - 164 - 6);
  assert.equal(both.content.y, 20);
  assert.equal(both.content.h, 300);

  const half = sidebarLayout(well, { left: { ...left, progress: 0.5 }, right: null }, 6);
  assert.equal(half.leftRect.w, 88);
  assert.equal(half.content.x, 10 + 88 + 3);
  assert.equal(half.content.w, 500 - 88 - 3);

  const closed = sidebarLayout(well, { left: { ...left, progress: 0 }, right: null }, 6);
  assert.equal(closed.leftRect, null);
  assert.deepEqual(closed.content, well);

  const clamped = sidebarLayout({ x: 0, y: 0, w: 100, h: 100 }, { left, right }, 6);
  assert.equal(clamped.leftRect.w, 45);
  assert.equal(clamped.rightRect.w, 43);
  assert.ok(clamped.content.w >= 0);

  assert.equal(sidebarOpenKey('p1', 'v-main', 'left', 'root:'), 'root:p1:v-main:left');
  assert.equal(sidebarOpenKey('gp1', 'v-notes', 'right', 'group:g1:'), 'group:g1:gp1:v-notes:right');
});
