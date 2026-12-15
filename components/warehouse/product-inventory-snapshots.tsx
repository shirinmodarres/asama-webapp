import { formatNumber } from "@/lib/expert/utils";
import { SepidarSnapshotDifference, SepidarSnapshotQuantity } from "@/components/warehouse/sepidar-snapshot";

type Row = { stockObjectId: string | null; stockTitle: string; realQuantity: number; reservedQuantity: number; availableForSale: number; sepidarQuantity: number | null; sepidarSyncedAt: string | null; sepidarFiscalYearRef: number | null };

export function ProductInventorySnapshots({ rows }: { rows: Row[] }) {
  return <div className="space-y-2">{rows.map((stock, index) => <div key={`${stock.stockObjectId || 'stock'}-${index}`} className="rounded-lg bg-[#F8FAFC] p-2 text-xs"><strong>{stock.stockTitle || stock.stockObjectId || "-"}</strong><div>موجودی سریالی: {formatNumber(stock.realQuantity)} • رزرو: {formatNumber(stock.reservedQuantity)} • قابل فروش: {formatNumber(stock.availableForSale)}</div><div>موجودی سپیدار: <SepidarSnapshotQuantity snapshot={stock} /> • مغایرت: <SepidarSnapshotDifference snapshot={stock} /></div></div>)}</div>;
}
