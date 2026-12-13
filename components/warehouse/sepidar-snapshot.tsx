import { formatDateTime, formatNumber } from "@/lib/expert/utils";

type Snapshot = { sepidarQuantity: number | null; sepidarSyncedAt: string | null; realQuantity: number };

export function SepidarSnapshotQuantity({ snapshot, aggregate = false }: { snapshot: Snapshot; aggregate?: boolean }) {
  if (snapshot.sepidarQuantity === null) return <span>همگام‌سازی نشده</span>;
  return <span><span>{formatNumber(snapshot.sepidarQuantity)}</span><span className="mt-1 block text-xs text-[#64748B]">{snapshot.sepidarSyncedAt ? `${aggregate ? "قدیمی‌ترین همگام‌سازی" : "آخرین همگام‌سازی"}: ${formatDateTime(snapshot.sepidarSyncedAt)}` : "زمان همگام‌سازی نامشخص"}</span></span>;
}

export function SepidarSnapshotDifference({ snapshot }: { snapshot: Snapshot }) {
  if (snapshot.sepidarQuantity === null) return <span>همگام‌سازی نشده</span>;
  const difference = snapshot.sepidarQuantity - snapshot.realQuantity;
  return <span className={difference !== 0 ? "font-bold text-[#B42318]" : undefined}>{formatNumber(difference)}</span>;
}
