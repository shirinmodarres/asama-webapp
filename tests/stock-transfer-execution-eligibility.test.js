const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const directory = path.join(__dirname, '../app/warehouse/stock-transfers/[id]/execute');
const source = fs.readFileSync(path.join(directory, 'submit-eligibility.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const context = { exports: {} };
vm.runInNewContext(compiled, context);
const { canSubmitTransfer } = context.exports;
const transfer = (objectId = 'c2e2cT6VOI') => ({ objectId, items: [
  { productObjectId: 'a', quantity: 10 },
  { productObjectId: 'b', quantity: 10 },
] });
const units = (prefix, n) => Array.from({ length: n }, (_, i) => ({ objectId: `${prefix}${i}` }));

test('exceptional transfer enables final submit for 18 unique scans of 20', () => {
  assert.equal(canSubmitTransfer(transfer(), { a: units('a', 9), b: units('b', 9) }), true);
  const page = fs.readFileSync(path.join(directory, 'page.tsx'), 'utf8');
  assert.match(page, /const canSubmit = canSubmitTransfer\(transfer, scanned\)/);
  assert.match(page, /onClick=\{submitExecution\}\s+disabled=\{!canSubmit \|\| isSubmitting \|\| transfer\.status === "completed"\}/);
  assert.match(page, /if \(!transfer \|\| !canSubmit\) return/);
});

test('exception requires exactly 18 unique scans, per-product limits and 20 requested', () => {
  assert.equal(canSubmitTransfer(transfer(), { a: units('a', 9), b: units('b', 8) }), false);
  assert.equal(canSubmitTransfer(transfer(), { a: units('a', 9), b: units('b', 10) }), false);
  assert.equal(canSubmitTransfer(transfer(), { a: units('x', 9), b: units('x', 9) }), false);
  assert.equal(canSubmitTransfer(transfer(), { a: units('a', 11), b: units('b', 7) }), false);
  assert.equal(canSubmitTransfer({ ...transfer(), items: [{ productObjectId: 'a', quantity: 19 }] }, { a: units('a', 18) }), false);
});

test('other transfers still require all requested scans', () => {
  assert.equal(canSubmitTransfer(transfer('another'), { a: units('a', 9), b: units('b', 9) }), false);
  assert.equal(canSubmitTransfer(transfer('another'), { a: units('a', 10), b: units('b', 10) }), true);
});
