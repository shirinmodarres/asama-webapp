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
  assert.match(renderToStaticMarkup(React.createElement(SepidarSnapshotQuantity, { snapshot: missing })), /aria-label="مقدار جاری سپیدار موجود نیست"/);
  assert.match(renderToStaticMarkup(React.createElement(SepidarSnapshotDifference, { snapshot: missing })), /aria-label="مقدار جاری سپیدار موجود نیست"/);
  const zero = { sepidarQuantity: 0, sepidarFiscalYearRef: 11, sepidarSyncedAt: '2026-01-01', realQuantity: 4 };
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

test('partial overview displays synced subtotal, counts and matched-only discrepancy', () => {
  const partial = { sepidarQuantity: 8, sepidarFiscalYearRef: 11, sepidarSyncedAt: '2026-01-01', realQuantity: 107, sepidarDiscrepancy: 1, sepidarSyncedProductCount: 2, sepidarTotalProductCount: 3 };
  const total = renderToStaticMarkup(React.createElement(SepidarSnapshotQuantity, { snapshot: partial, aggregate: true }));
  assert.match(total, /همگام‌سازی ناقص/);
  assert.match(total, /2 \/ 3/);
  assert.match(total, />8</);
  const difference = renderToStaticMarkup(React.createElement(SepidarSnapshotDifference, { snapshot: partial, aggregate: true }));
  assert.match(difference, />1</);
  assert.doesNotMatch(difference, /-99/);
  const mixed = { ...partial, sepidarQuantity: null, sepidarMixedFiscalYears: true };
  assert.match(renderToStaticMarkup(React.createElement(SepidarSnapshotQuantity, { snapshot: mixed, aggregate: true })), /سال‌های مالی متفاوت/);
});

test('support and manager can reach the manual sync action; warehouse cannot', () => {
  const page = fs.readFileSync('components/warehouse/warehouse-stocks-view.tsx', 'utf8');
  assert.match(page, /role === "manager" \|\| role === "support"/);
  assert.match(page, /همگام‌سازی موجودی سپیدار/);
  const supportPage = fs.readFileSync('app/support/product-stock-inventory/page.tsx', 'utf8');
  assert.match(supportPage, /role === "manager" \|\| role === "support"/);
});


test('active stock list includes Etka and warehouses without serial inventory', () => {
  const source = fs.readFileSync('lib/utils/active-warehouses.ts', 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const result = { exports: {} };
  vm.runInThisContext(`(function(module, exports) { ${compiled}\n})`)(result, result.exports);
  const stocks = [{ title: 'Etka', isActive: true, totalUnitCount: 0 }, { title: 'inactive', isActive: false, totalUnitCount: 1 }, { title: 'other', isActive: true, totalUnitCount: 3 }];
  assert.deepEqual(result.exports.activeWarehouses(stocks).map((stock) => stock.title), ['Etka', 'other']);
});

test('inventory table paginates 2,279 rows instead of rendering them all', () => {
  const input = fs.readFileSync('components/shared/data-table.tsx', 'utf8');
  const js = ts.transpileModule(input, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require, module, exports) { ${js}\n})`)((name) => {
    if (name === 'react' || name === 'react/jsx-runtime') return require(name);
    if (name === '@/components/ui/card') return { Card: ({ children }) => React.createElement('div', null, children) };
    if (name === '@/lib/utils') return { cn: (...args) => args.filter((arg) => typeof arg === 'string').join(' ') };
    throw new Error(`Unexpected dependency ${name}`);
  }, mod, mod.exports);
  const rows = Array.from({ length: 2279 }, (_, id) => ({ id }));
  const html = renderToStaticMarkup(React.createElement(mod.exports.DataTable, { columns: [{ key: 'id', header: 'ID', render: (row) => `ID-${row.id}` }], rows, rowKey: (row) => String(row.id), pageSize: 50 }));
  assert.match(html, /ID-49/);
  assert.doesNotMatch(html, /ID-50/);
  assert.match(html, /بعدی/);
});

test('missing fiscal year is not displayed as a current snapshot', () => {
  const row = { sepidarQuantity: 0, sepidarFiscalYearRef: null, sepidarSyncedAt: null, realQuantity: 3 };
  assert.match(renderToStaticMarkup(React.createElement(SepidarSnapshotQuantity, { snapshot: row })), /مقدار جاری سپیدار موجود نیست/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(SepidarSnapshotDifference, { snapshot: row })), />-3</);
});
