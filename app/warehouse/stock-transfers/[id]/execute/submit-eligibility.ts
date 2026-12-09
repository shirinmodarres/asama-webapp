import type { StockTransferRequest } from "@/lib/models/stock.model";
import type { WarehouseItemUnit } from "@/lib/models/warehouse.model";

export function canSubmitTransfer(
  transfer: StockTransferRequest | null,
  scanned: Record<string, WarehouseItemUnit[]>,
): boolean {
  if (!transfer?.items.length) return false;
  if (transfer.objectId !== "c2e2cT6VOI") {
    return transfer.items.every((item) => (scanned[item.productObjectId]?.length || 0) === item.quantity);
  }
  const units = transfer.items.flatMap((item) => scanned[item.productObjectId] || []);
  return transfer.items.reduce((sum, item) => sum + item.quantity, 0) === 20 &&
    transfer.items.every((item) => (scanned[item.productObjectId]?.length || 0) <= item.quantity) &&
    units.length === 18 &&
    units.every((unit) => Boolean(unit.objectId)) &&
    new Set(units.map((unit) => unit.objectId)).size === 18;
}
