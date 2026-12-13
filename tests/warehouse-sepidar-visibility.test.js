const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ts = require('typescript');

const source = fs.readFileSync('components/warehouse/sepidar-snapshot.tsx', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const moduleData = { exports: {} };
vm.runInThisContext(`(function(require, module, exports) { ${compiled}\n})`)((name) => {
  if (name === 'react/jsx-runtime') return require(name);
  if (name === '@/lib/expert/utils') return { formatNumber: (n) => String(n), formatDateTime: (d) => d };
  throw new Error(`Unexpected dependency ${name}`);
}, moduleData, moduleData.exports);
const { SepidarSnapshotQuantity, SepidarSnapshotDifference } = moduleData.exports;

test('rendered snapshot distinguishes unsynced from zero and highlights discrepancy', () => {
  const missing = { sepidarQuantity: null, sepidarSyncedAt: null, realQuantity: 4 };
  assert.match(renderToStaticMarkup(React.createElement(SepidarSnapshotQuantity, { snapshot: missing })), /همگام‌سازی نشده/);
  assert.match(renderToStaticMarkup(React.createElement(SepidarSnapshotDifference, { snapshot: missing })), /همگام‌سازی نشده/);
  const zero = { sepidarQuantity: 0, sepidarSyncedAt: '2026-01-01', realQuantity: 4 };
  assert.match(renderToStaticMarkup(React.createElement(SepidarSnapshotQuantity, { snapshot: zero })), /0.*2026-01-01/);
  const difference = renderToStaticMarkup(React.createElement(SepidarSnapshotDifference, { snapshot: zero }));
  assert.match(difference, /-4/);
  assert.match(difference, /#B42318/);
});

test('all six role routes select the shared overview and detail views', () => {
  for (const [prefix, role] of [['support/warehouse', 'support'], ['manager/warehouse', 'manager'], ['warehouse', 'warehouse']]) {
    const overview = fs.readFileSync(`app/${prefix}/stocks/page.tsx`, 'utf8');
    const detail = fs.readFileSync(`app/${prefix}/stocks/[stockObjectId]/page.tsx`, 'utf8');
    assert.match(overview, /<WarehouseStocksView/);
    assert.match(detail, /<WarehouseStockDetailView/);
    assert.ok(overview.includes(`role="${role}"`));
    assert.ok(detail.includes(`role="${role}"`));
  }
  for (const file of ['components/warehouse/warehouse-stocks-view.tsx', 'components/warehouse/warehouse-stock-detail-view.tsx']) {
    const content = fs.readFileSync(file, 'utf8');
    for (const label of ['موجودی سریالی', 'موجودی سپیدار', 'مغایرت موجودی']) assert.ok(content.includes(label), `${file}: ${label}`);
    assert.match(content, /SepidarSnapshotQuantity/);
    assert.match(content, /SepidarSnapshotDifference/);
  }
});
