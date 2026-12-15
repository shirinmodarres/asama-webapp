import { formatNumber } from "@/lib/expert/utils";
import type { syncSepidarInventory } from "@/lib/services/stock.service";

type SyncReport = Awaited<ReturnType<typeof syncSepidarInventory>>;

export function SepidarSyncReport({ report }: { report: SyncReport }) {
  return <details className="rounded-lg border border-[#E2E8F0] bg-white p-4 text-sm"><summary className="cursor-pointer font-semibold">گزارش همگام‌سازی و موارد بدون تطبیق</summary><p className="mt-2">رکوردهای جدید: {formatNumber(report.created?.length ?? 0)}</p><p className="mt-2">جفت‌های سپیدار بدون موجودی ثبت‌شده: {formatNumber(report.missingInventoryPairs?.length ?? 0)}؛ موجودی‌های فاقد تصویر سپیدار در زمان بررسی: {formatNumber(report.unsyncedInventory?.length ?? 0)}</p><ul className="mt-2 space-y-1" dir="ltr">{(report.missingInventoryPairs || []).map((pair) => <li key={`${pair.itemId}:${pair.stockId}`}>ItemID: {pair.itemId}, StockID: {pair.stockId}</li>)}{(report.unsyncedInventory || []).map((item) => <li key={item.inventoryObjectId}>Inventory: {item.inventoryObjectId}, ItemID: {item.itemId || "-"}, StockID: {item.stockId || "-"}, reason: {item.reason}</li>)}</ul></details>;
}
