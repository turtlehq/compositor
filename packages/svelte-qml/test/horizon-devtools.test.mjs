import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, tools } from '../devtools/mcp.mjs';
import { readSheet, resetFormulaSheetForTests, resetFormulas, setFormula } from '../../../apps/compositor/src/motion/formula-sheet.js';
import { installHorizonFormulaDevtools as installStub } from '../../../apps/compositor/src/devtools/formula-devtools-stub.js';
import { installHorizonFormulaDevtools as installWeb } from '../../../apps/compositor/src/devtools/formula-devtools-web.js';

test.beforeEach(() => {
  resetFormulaSheetForTests();
});

test('mcp lists sheet, setFormula, and resetFormulas with schemas', async () => {
  const listed = (await handle({ method: 'tools/list' })).tools;
  for (const name of ['sheet', 'setFormula', 'resetFormulas']) {
    const tool = listed.find((entry) => entry.name === name);
    assert.ok(tool, `${name} is listed`);
    assert.equal(tool.inputSchema.type, 'object');
  }
  assert.deepEqual(tools.find((entry) => entry.name === 'setFormula').inputSchema.required, ['path', 'expression']);
});

test('mcp formula tools report hub failures as clear tool errors', async () => {
  const failed = await handle(
    { method: 'tools/call', params: { name: 'sheet' } },
    async () => {
      throw new Error('Unknown command sheet.');
    }
  );
  assert.equal(failed.isError, true);
  assert.match(failed.content[0].text, /Unknown command sheet/);
});

test('formula command helpers return structured validation errors', () => {
  installStub();
  const sheet = readSheet('curves.snappy');
  assert.equal(sheet.ok, true);
  const bad = setFormula('curves.snappy', '$unknown($t)');
  assert.equal(bad.ok, false);
  assert.equal(bad.errors[0].path, 'curves.snappy');
  const missing = setFormula('', '1');
  assert.equal(missing.ok, false);
  const reset = resetFormulas();
  assert.equal(reset.ok, true);
});

test('web formula hook installs callable sheet commands', () => {
  installWeb();
  assert.equal(typeof globalThis.horizonFormulas.setFormula, 'function');
  const ok = globalThis.horizonFormulaCommands.setFormula({ path: 'curves.snappy', expression: '$t' });
  assert.equal(ok.ok, true);
  const bad = globalThis.horizonFormulaCommands.setFormula({ expression: '$t' });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0].error, /requires path/);
  globalThis.horizonFormulaCommands.resetFormulas();
});
