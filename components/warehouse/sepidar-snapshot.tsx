import { formatDateTime, formatNumber } from "@/lib/expert/utils";

type Snapshot = { sepidarQuantity: number | null; sepidarSyncedAt: string | null; realQuantity: number; sepidarDiscrepancy?: number | null; sepidarSyncedProductCount?: number; sepidarTotalProductCount?: number; sepidarMixedFiscalYears?: boolean; sepidarFiscalYearRef?: number | null };

export function SepidarSnapshotQuantity({ snapshot, aggregate = false }: { snapshot: Snapshot; aggregate?: boolean }) {
  const counts = aggregate && snapshot.sepidarTotalProductCount !== undefined ? `${formatNumber(snapshot.sepidarSyncedProductCount ?? 0)} / ${formatNumber(snapshot.sepidarTotalProductCount)} کالا` : null;
  if (snapshot.sepidarQuantity === null || snapshot.sepidarFiscalYearRef == null) return <span aria-label="مقدار جاری سپیدار موجود نیست">{snapshot.sepidarMixedFiscalYears ? "سال‌های مالی متفاوت" : null}{counts ? <span className="mt-1 block text-xs text-[#64748B]">{counts}</span> : null}</span>;
  const partial = aggregate && (snapshot.sepidarSyncedProductCount ?? 0) < (snapshot.sepidarTotalProductCount ?? 0);
  return <span><span>{formatNumber(snapshot.sepidarQuantity)}</span>{partial ? <span className="mt-1 block text-xs font-semibold text-amber-700">همگام‌سازی ناقص</span> : null}{counts ? <span className="mt-1 block text-xs text-[#64748B]">{counts}</span> : null}<span className="mt-1 block text-xs text-[#64748B]">{snapshot.sepidarSyncedAt ? `${aggregate ? "قدیمی‌ترین همگام‌سازی" : "آخرین همگام‌سازی"}: ${formatDateTime(snapshot.sepidarSyncedAt)}` : "زمان همگام‌سازی نامشخص"}</span></span>;
}

export function SepidarSnapshotDifference({ snapshot, aggregate = false }: { snapshot: Snapshot; aggregate?: boolean }) {
  if (snapshot.sepidarQuantity === null || snapshot.sepidarFiscalYearRef == null) return <span aria-label="مقدار جاری سپیدار موجود نیست" />;
  const difference = aggregate ? snapshot.sepidarDiscrepancy : snapshot.sepidarQuantity - snapshot.realQuantity;
  if (difference == null) return <span>نامشخص</span>;
  return <span className={difference !== 0 ? "font-bold text-[#B42318]" : undefined}>{formatNumber(difference)}</span>;
}
