const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('app/warehouse/inbound/receipt-batches.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleData = { exports: {} };
vm.runInThisContext(`(function(module, exports) { ${code}\n})`)(moduleData, moduleData.exports);
const { splitInboundReceiptGroups } = moduleData.exports;

test('splits 401 units into receipts of 200, 200, and 1 without losing product associations', () => {
  const groups = [{ productObjectId: 'a', units: Array.from({ length: 150 }, (_, i) => `a${i}`) }, { productObjectId: 'b', units: Array.from({ length: 251 }, (_, i) => `b${i}`) }];
  const batches = splitInboundReceiptGroups(groups);
  assert.deepEqual(batches.map((batch) => batch.reduce((sum, group) => sum + group.units.length, 0)), [200, 200, 1]);
  assert.deepEqual(batches.flatMap((batch) => batch.flatMap((group) => group.units.map((unit) => `${group.productObjectId}:${unit}`))), groups.flatMap((group) => group.units.map((unit) => `${group.productObjectId}:${unit}`)));
});

test('keeps a 200-row receipt whole and emits no empty receipts', () => {
  assert.equal(splitInboundReceiptGroups([{ productObjectId: 'a', units: Array(200).fill('x') }]).length, 1);
  assert.equal(splitInboundReceiptGroups([{ productObjectId: 'a', units: [] }]).length, 0);
});
