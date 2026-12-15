import { getProductStatusLabel } from "@/lib/domain/statuses";
import type {
  Product,
  ProductStatus,
  SepidarProductSyncSummary,
} from "@/lib/models/product.model";
import {
  toBooleanValue,
  toNullableString,
  toNumberValue,
  toRecord,
  toStringValue,
} from "@/lib/mappers/mapper-utils";
import { normalizeDigits } from "@/lib/utils/number-format";
import { mapProductWarehouseInventoryListDto } from "@/lib/mappers/warehouse.mapper";

export function mapProductDto(dto: unknown): Product {
  const record = toRecord(dto);
  const objectId = toStringValue(record.objectId);
  const id = normalizeDigits(
    toStringValue(record.id) || toStringValue(record.sku),
  );
  const sku = normalizeDigits(
    toStringValue(record.sku) || toStringValue(record.id),
  );
  const inventories = mapProductWarehouseInventoryListDto(
    record.inventories ??
      record.warehouseInventories ??
      record.inventorySummary,
  );
  const generalInventories = inventories.filter((inventory) =>
    isGeneralWarehouseType(inventory.warehouseType),
  );
  const najaInventories = inventories.filter(
    (inventory) => inventory.warehouseType === "naja",
  );
  const inventorySalesStock = sumInventory(generalInventories, "stock");
  const inventoryReservedStock = sumInventory(
    generalInventories,
    "reservedStock",
  );
  const inventoryAvailableStock = sumInventory(
    generalInventories,
    "availableStock",
  );
  const inventoryWarehouseStock = sumInventory(inventories, "stock");
  const inventoryWarehouseAvailableStock = sumInventory(
    inventories,
    "availableStock",
  );
  const inventoryNajaStock = sumInventory(najaInventories, "stock");

  const salesStock = inventories.length
    ? inventorySalesStock
    : toNumberValue(record.salesStock ?? record.totalStock);
  const warehouseStock = inventories.length
    ? inventoryWarehouseStock
    : toNumberValue(record.warehouseStock);
  const reservedStock = inventories.length
    ? inventoryReservedStock
    : toNumberValue(record.reservedStock);
  const backendAvailableQuantity =
    record.availableForSale ??
    record.availableQuantity ??
    record.availableSalesQuantity ??
    record.availableStock ??
    record.salesCapacity;
  const backendSalesCapacity =
    record.salesCapacity ??
    (record.useFullRealQuantityForSales === true
      ? record.realQuantity
      : record.salesQuantity);
  const availableStock =
    backendAvailableQuantity !== undefined &&
    backendAvailableQuantity !== null
      ? toNumberValue(backendAvailableQuantity)
      : inventories.length
        ? inventoryAvailableStock
        : salesStock - reservedStock;
  const salesCapacity =
    backendSalesCapacity !== undefined && backendSalesCapacity !== null
      ? toNumberValue(backendSalesCapacity)
      : availableStock;
  const warehouseAvailableStock = inventories.length
    ? inventoryWarehouseAvailableStock
    : record.warehouseAvailableStock === undefined
      ? warehouseStock
      : toNumberValue(record.warehouseAvailableStock);
  const najaInventoryQty = inventories.length
    ? inventoryNajaStock
    : toNumberValue(record.najaInventoryQty);
  const brandName = toNullableString(record.brandName) || toNullableString(record.brand);
  const sepidarPropertyValues = Array.isArray(record.sepidarPropertyValues)
    ? record.sepidarPropertyValues.map((value) => {
        const property = toRecord(value);
        return {
          PropertyRef:
            typeof property.PropertyRef === "number"
              ? property.PropertyRef
              : toNullableString(property.PropertyRef),
          Value:
            typeof property.Value === "number"
              ? property.Value
              : toNullableString(property.Value),
        };
      })
    : [];

  return {
    objectId,
    productObjectId: toNullableString(record.productObjectId) || objectId,
    id,
    sku,
    barcode: toNullableString(record.barcode ?? record.productBarcode),
    sepidarItemId:
      record.sepidarItemId === undefined || record.sepidarItemId === null
        ? null
        : toNumberValue(record.sepidarItemId),
    sepidarCode: toNullableString(record.sepidarCode ?? record.code),
    name: toStringValue(record.name ?? record.title),
    brand: toStringValue(record.brand),
    brandName,
    saleGroupRef: toNullableString(record.saleGroupRef),
    sepidarPropertyValues,
    model: toNullableString(record.model),
    category: toStringValue(record.category),
    unit: toStringValue(record.unit) || "عدد",
    unitPrice: toNumberValue(record.unitPrice ?? record.fee ?? record.price),
    priceNoteItemId:
      record.priceNoteItemId === undefined || record.priceNoteItemId === null
        ? null
        : toNumberValue(record.priceNoteItemId),
    priceListId: toNullableString(record.priceListId),
    priceListItemId: toNullableString(record.priceListItemId),
    priceListTitle: toNullableString(record.priceListTitle),
    pricingSource: toNullableString(record.pricingSource),
    priceListConflict: record.priceListConflict === true,
    priceListConflicts: Array.isArray(record.priceListConflicts)
      ? record.priceListConflicts.map((value) => {
          const conflict = toRecord(value);
          return {
            priceListId: toNullableString(conflict.priceListId),
            priceListItemId: toNullableString(conflict.priceListItemId),
            unitPrice:
              conflict.unitPrice === undefined || conflict.unitPrice === null
                ? null
                : toNumberValue(conflict.unitPrice),
          };
        })
      : [],
    description: toNullableString(record.description),
    isSyncedFromSepidar:
      toBooleanValue(
        record.isSyncedFromSepidar ??
          record.syncedFromSepidar ??
          record.isSepidarSynced,
      ) ||
      [
        toStringValue(record.source),
        toStringValue(record.sourceSystem),
        toStringValue(record.syncSource),
      ].some((source) => source.toLowerCase() === "sepidar"),
    isActive:
      record.isActive === undefined || record.isActive === null
        ? null
        : toBooleanValue(record.isActive),
    isSellable:
      record.isSellable === undefined || record.isSellable === null
        ? null
        : toBooleanValue(record.isSellable),
    status: mapProductStatus(record.status),
    statusLabel:
      getProductStatusLabel(toStringValue(record.status)) ||
      toStringValue(record.statusLabel),
    totalStock: salesStock,
    salesStock,
    warehouseStock,
    reservedStock,
    availableStock,
    availableForSale: availableStock,
    availableSalesQuantity: availableStock,
    hasAvailableSalesQuantity: false,
    salesCapacity,
    inventorySource: toStringValue(record.inventorySource),
    availableStocks: [],
    warehouseAvailableStock,
    najaInventoryQty,
    inventories,
    createdAt: toStringValue(record.createdAt),
    updatedAt: toStringValue(record.updatedAt),
  };
}

export function createDeprecatedProductInventoryFields(): Pick<
  Product,
  | "totalStock"
  | "salesStock"
  | "warehouseStock"
  | "reservedStock"
  | "availableStock"
  | "warehouseAvailableStock"
  | "najaInventoryQty"
  | "inventories"
> {
  return {
    totalStock: 0,
    salesStock: 0,
    warehouseStock: 0,
    reservedStock: 0,
    availableStock: 0,
    warehouseAvailableStock: 0,
    najaInventoryQty: 0,
    inventories: [],
  };
}

export function mapProductListDto(dto: unknown): Product[] {
  return Array.isArray(dto) ? dto.map(mapProductDto) : [];
}

export function mapProductOrderOptionDto(dto: unknown): Product {
  const record = toRecord(dto);
  const product = mapProductDto(dto);
  const hasAvailableSalesQuantity = Object.prototype.hasOwnProperty.call(
    record,
    "availableSalesQuantity",
  );
  if (!hasAvailableSalesQuantity && process.env.NODE_ENV === "development") {
    console.warn(
      "[ORDER_OPTIONS_MISSING_AVAILABLE_SALES_QUANTITY]",
      record,
    );
  }
  const availableForSale = toNumberValue(
    record.availableForSale ??
      record.availableSalesQuantity ??
      record.salesCapacity,
  );
  return {
    ...product,
    availableForSale,
    availableSalesQuantity: availableForSale,
    hasAvailableSalesQuantity,
    inventorySource: "order_options",
    inventorySnapshots: Array.isArray(record.inventorySnapshots) ? record.inventorySnapshots.map((value) => {
      const stock = toRecord(value);
      return {
        stockObjectId: toStringValue(stock.stockObjectId),
        stockTitle: toStringValue(stock.stockTitle),
        realQuantity: toNumberValue(stock.realQuantity),
        reservedQuantity: toNumberValue(stock.reservedQuantity),
        availableForSale: toNumberValue(stock.availableForSale),
        sepidarQuantity: stock.sepidarQuantity == null ? null : toNumberValue(stock.sepidarQuantity),
        sepidarSyncedAt: toNullableString(stock.sepidarSyncedAt),
        sepidarFiscalYearRef: stock.sepidarFiscalYearRef == null ? null : toNumberValue(stock.sepidarFiscalYearRef),
      };
    }) : [],
    availableStocks: Array.isArray(record.availableStocks)
      ? record.availableStocks.map((value) => {
          const stock = toRecord(value);
          return {
            stockObjectId: toStringValue(stock.stockObjectId),
            sepidarStockId:
              stock.sepidarStockId === null ||
              stock.sepidarStockId === undefined
                ? null
                : toNumberValue(stock.sepidarStockId),
            stockTitle: toStringValue(stock.stockTitle),
            realQuantity: toNumberValue(stock.realQuantity),
            salesQuantity: toNumberValue(stock.salesQuantity),
            reservedQuantity: toNumberValue(stock.reservedQuantity),
            useFullRealQuantityForSales:
              stock.useFullRealQuantityForSales === true,
            salesCapacity: toNumberValue(
              stock.salesCapacity ??
                (stock.useFullRealQuantityForSales === true
                  ? stock.realQuantity
                  : stock.salesQuantity),
            ),
            availableForSale: toNumberValue(
              stock.availableForSale ??
                stock.availableSalesQuantity ??
                stock.salesCapacity,
            ),
            availableSalesQuantity: toNumberValue(
              stock.availableForSale ??
                stock.availableSalesQuantity ??
                stock.salesCapacity,
            ),
          };
        })
      : [],
  };
}

export function mapProductOrderOptionListDto(dto: unknown): Product[] {
  return Array.isArray(dto) ? dto.map(mapProductOrderOptionDto) : [];
}

export function mapSepidarProductSyncSummaryDto(
  dto: unknown,
): SepidarProductSyncSummary {
  const response = toRecord(dto);
  const record = toRecord(response.summary ?? response);
  return {
    total: toNumberValue(
      record.total ?? record.totalCount ?? record.totalFromSepidar,
    ),
    processed: toNumberValue(record.processed ?? record.processedCount),
    created: toNumberValue(record.created ?? record.createdCount),
    updated: toNumberValue(record.updated ?? record.updatedCount),
    rejected: toNumberValue(
      record.rejected ?? record.rejectedCount ?? record.skippedCount,
    ),
    failed: toNumberValue(
      record.failed ?? record.failedCount ?? record.errorCount,
    ),
  };
}

function mapProductStatus(value: unknown): ProductStatus {
  return value === "inactive" ? "inactive" : "active";
}

function isGeneralWarehouseType(type: string): boolean {
  return type === "general" || type === "normal" || !type;
}

function sumInventory(
  inventories: Array<{
    stock: number;
    reservedStock: number;
    availableStock: number;
  }>,
  field: "stock" | "reservedStock" | "availableStock",
): number {
  return inventories.reduce((sum, inventory) => sum + inventory[field], 0);
}
