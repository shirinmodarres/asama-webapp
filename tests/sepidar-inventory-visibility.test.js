const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(file, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInThisContext(`(function(require, module, exports) { ${code}\n})`)((name) => {
    if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  }, module, module.exports);
  return module.exports;
}
const numbers = load('lib/utils/number-format.ts');
const utils = load('lib/mappers/mapper-utils.ts', { '@/lib/utils/number-format': numbers });
const mapper = load('lib/mappers/stock.mapper.ts', { '@/lib/mappers/mapper-utils': utils, '@/lib/utils/number-format': numbers });

test('inventory mapping preserves unsynced null separately from zero', () => {
  const missing = mapper.mapProductStockInventoryDto({ objectId: 'i', realQuantity: 4 });
  assert.equal(missing.sepidarQuantity, null);
  assert.equal(missing.sepidarSyncedAt, null);
  assert.equal(missing.sepidarFiscalYearRef, null);
  const zero = mapper.mapProductStockInventoryDto({ objectId: 'i', realQuantity: 4, sepidarQuantity: 0, sepidarFiscalYearRef: 11, sepidarSyncedAt: '2026-01-01T00:00:00.000Z' });
  assert.equal(zero.sepidarQuantity, 0);
  assert.equal(zero.sepidarQuantity - zero.realQuantity, -4);
  assert.equal(zero.sepidarFiscalYearRef, 11);
  assert.equal(zero.sepidarSyncedAt, '2026-01-01T00:00:00.000Z');
});

test('expert display snapshots preserve zero and do not change order availability', () => {
  const products = load('lib/mappers/product.mapper.ts', {
    '@/lib/domain/statuses': { getProductStatusLabel: () => '' },
    '@/lib/mappers/mapper-utils': utils,
    '@/lib/utils/number-format': numbers,
    '@/lib/mappers/warehouse.mapper': { mapProductWarehouseInventoryListDto: () => [] },
  });
  const dto = { objectId: 'p', availableForSale: 4, availableSalesQuantity: 4, availableStocks: [], inventorySnapshots: [{ stockObjectId: 's', stockTitle: 'Etka', realQuantity: 0, reservedQuantity: 0, availableForSale: 0, sepidarQuantity: 0, sepidarFiscalYearRef: 11 }, { stockObjectId: 'u', sepidarQuantity: null }] };
  const mapped = products.mapProductOrderOptionDto(dto);
  assert.equal(mapped.availableForSale, 4);
  assert.equal(mapped.availableStocks.length, 0);
  assert.equal(mapped.inventorySnapshots.length, 2);
  assert.equal(mapped.inventorySnapshots[0].sepidarQuantity, 0);
  assert.equal(mapped.inventorySnapshots[1].sepidarQuantity, null);
});
