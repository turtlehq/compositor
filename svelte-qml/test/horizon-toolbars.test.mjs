import test from 'node:test';
import assert from 'node:assert/strict';
import { activeTabIdForPane, toolbarForPane, toolbarHeightForPane } from '../examples/horizon/toolbars.js';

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
