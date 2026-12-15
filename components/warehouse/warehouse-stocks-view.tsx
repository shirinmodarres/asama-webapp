"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { SepidarSnapshotDifference, SepidarSnapshotQuantity } from "@/components/warehouse/sepidar-snapshot";
import { SepidarSyncReport } from "@/components/warehouse/sepidar-sync-report";
import { syncSepidarInventory } from "@/lib/services/stock.service";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import type { DataTableColumn } from "@/components/shared/data-table";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingState } from "@/components/shared/loading-state";
import { PageErrorMessage } from "@/components/shared/page-error-message";
import { SectionHeader } from "@/components/shared/section-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/api/api-error";
import type { PanelRoleKey } from "@/lib/domain/roles";
import { formatDateTime, formatNumber } from "@/lib/expert/utils";
import type { WarehouseStockUnitSummary } from "@/lib/models/warehouse.model";
import { listWarehouseStocksWithUnits } from "@/lib/services/warehouse.service";
import { formatFaDigits } from "@/lib/utils/number-format";
import { activeWarehouses } from "@/lib/utils/active-warehouses";

interface WarehouseStocksViewProps {
  role: Extract<PanelRoleKey, "support" | "manager" | "warehouse">;
  basePath: string;
}

export function WarehouseStocksView({ role, basePath }: WarehouseStocksViewProps) {
  const [rows, setRows] = useState<WarehouseStockUnitSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncReport, setSyncReport] = useState<Awaited<ReturnType<typeof syncSepidarInventory>> | null>(null);

  const loadRows = async (query = "") => {
    setIsLoading(true);
    setError("");
    try {
      setRows(activeWarehouses(await listWarehouseStocksWithUnits(query)));
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadRows(search);
    }, 250);
    return () => window.clearTimeout(timeoutId);
  }, [search]);

  const handleSync = async () => {
    setIsSyncing(true);
    setError("");
    try {
      const report = await syncSepidarInventory();
      setSyncReport(report);
      await loadRows(search);
    } catch (syncError) {
      setError(getErrorMessage(syncError));
    } finally {
      setIsSyncing(false);
    }
  };

  const columns: DataTableColumn<WarehouseStockUnitSummary>[] = [
    {
      key: "title",
      header: "انبار",
      render: (row) => (
        <div>
          <p className="font-semibold text-[#102034]">{row.title || "-"}</p>
          <p className="mt-1 text-xs text-[#64748B]">
            {row.code ? formatFaDigits(row.code) : "-"}
          </p>
        </div>
      ),
    },
    {
      key: "productCount",
      header: "تعداد کالا",
      render: (row) => formatNumber(row.totalProductCount),
    },
    {
      key: "unitCount",
      header: "تعداد واحد",
      render: (row) => formatNumber(row.totalUnitCount),
    },
    {
      key: "realQuantity",
      header: "موجودی سریالی",
      render: (row) => formatNumber(row.realQuantity),
    },
    { key: "sepidarQuantity", header: "موجودی سپیدار", render: (row) => <SepidarSnapshotQuantity snapshot={row} aggregate /> },
    { key: "sepidarDifference", header: "مغایرت موجودی", render: (row) => <SepidarSnapshotDifference snapshot={row} aggregate /> },
    {
      key: "reservedQuantity",
      header: "رزرو شده",
      render: (row) => formatNumber(row.reservedQuantity),
    },
    {
      key: "availableForSale",
      header: "قابل فروش",
      render: (row) => formatNumber(row.availableForSale),
    },
    {
      key: "exitedQuantity",
      header: "خارج شده",
      render: (row) => formatNumber(row.exitedQuantity),
    },
    {
      key: "sync",
      header: "آخرین همگام‌سازی فهرست انبارها",
      render: (row) =>
        row.lastSepidarSyncAt ? formatDateTime(row.lastSepidarSyncAt) : "-",
    },
    {
      key: "actions",
      header: "عملیات",
      render: (row) => (
        <Button asChild type="button" size="sm" variant="outline">
          <Link href={`${basePath}/${row.objectId}`}>مشاهده موجودی</Link>
        </Button>
      ),
    },
  ];

  return (
    <DashboardLayout role={role} title="انبارها">
      <SectionHeader
        title="موجودی قابل ردیابی انبارها"
        description="موجودی هر انبار بر اساس کدهای رهگیری و سریال‌های ثبت‌شده"
        actions={role === "manager" || role === "support" ? <Button type="button" variant="outline" onClick={() => void handleSync()} disabled={isSyncing}>{isSyncing ? "در حال همگام‌سازی..." : "همگام‌سازی موجودی سپیدار"}</Button> : undefined}
      />
      {syncReport ? <SepidarSyncReport report={syncReport} /> : null}

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
        <label className="grid gap-2 text-sm font-medium text-[#334155]">
          <span>جستجو در انبارها</span>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-[#6CAE75]" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="جستجو بر اساس نام یا کد انبار"
              className="pr-10"
            />
          </div>
        </label>
      </section>

      {isLoading ? (
        <LoadingState title="در حال دریافت انبارها" />
      ) : error ? (
        <PageErrorMessage title="دریافت انبارها انجام نشد" message={error} />
      ) : rows.length ? (
        <DataTable
              pageSize={50}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.objectId}
        />
      ) : (
        <EmptyState
          title="انباری یافت نشد"
          description="پس از ثبت ورود کالا، تعداد واحدهای هر انبار اینجا نمایش داده می‌شود."
        />
      )}
    </DashboardLayout>
  );
}
