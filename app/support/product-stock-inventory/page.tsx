"use client";

import { useEffect, useMemo, useState } from "react";
import { Save, Search } from "lucide-react";
import { SepidarSnapshotQuantity, SepidarSnapshotDifference } from "@/components/warehouse/sepidar-snapshot";
import { SepidarSyncReport } from "@/components/warehouse/sepidar-sync-report";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import type { DataTableColumn } from "@/components/shared/data-table";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { LoadingState } from "@/components/shared/loading-state";
import { SectionHeader } from "@/components/shared/section-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { getErrorMessage } from "@/lib/api/api-error";
import { formatNumber } from "@/lib/expert/utils";
import type {
  BulkUpdateProductStockInventoryFailure,
  ProductStockInventory,
} from "@/lib/models/stock.model";
import {
  bulkUpdateProductStockInventory,
  listProductStockInventory,
  syncSepidarInventory,
} from "@/lib/services/stock.service";
import { formatFaDigits, toNumber } from "@/lib/utils/number-format";
import type { RoleKey } from "@/lib/types";

interface DraftState {
  salesQuantity: string;
  useFullRealQuantityForSales: boolean;
}

function getBrandLabel(row: ProductStockInventory) {
  return row.brandName || row.brandTitle || "-";
}

export function ProductStockInventoryPage({ role }: { role: RoleKey }) {
  const [rows, setRows] = useState<ProductStockInventory[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncReport, setSyncReport] = useState<Awaited<ReturnType<typeof syncSepidarInventory>> | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [activeStockKey, setActiveStockKey] = useState("");
  const [search, setSearch] = useState("");
  const [failedUpdates, setFailedUpdates] = useState<
    BulkUpdateProductStockInventoryFailure[]
  >([]);

  const loadRows = async () => {
    const data = await listProductStockInventory();
    setRows(data);
    setDrafts(
      Object.fromEntries(
        data.map((row) => [
          row.objectId,
          {
            salesQuantity: String(row.salesQuantity),
            useFullRealQuantityForSales: row.useFullRealQuantityForSales,
          },
        ]),
      ),
    );
  };

  useEffect(() => {
    let isMounted = true;
    async function load() {
      setIsLoading(true);
      setError("");
      try {
        await loadRows();
      } catch (loadError) {
        if (isMounted) setError(getErrorMessage(loadError));
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const updateDraft = (objectId: string, patch: Partial<DraftState>) => {
    setMessage("");
    setFailedUpdates([]);
    setDrafts((current) => ({
      ...current,
      [objectId]: {
        salesQuantity: current[objectId]?.salesQuantity ?? "0",
        useFullRealQuantityForSales:
          current[objectId]?.useFullRealQuantityForSales ?? false,
        ...patch,
      },
    }));
  };

  const isSalesQuantityEdited = (row: ProductStockInventory) => {
    const draft = drafts[row.objectId];
    if (!draft) return false;
    return draft.salesQuantity.trim() !== String(row.salesQuantity);
  };

  const isUseFullEdited = (row: ProductStockInventory) => {
    const draft = drafts[row.objectId];
    return draft
      ? draft.useFullRealQuantityForSales !== row.useFullRealQuantityForSales
      : false;
  };

  const dirtyRows = rows.filter((row) => {
    const draft = drafts[row.objectId];
    if (!draft) return false;
    return isSalesQuantityEdited(row) || isUseFullEdited(row);
  });
  const hasDirtyChanges = dirtyRows.length > 0;
  const warehouseGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        title: string;
        code: number | null;
        rows: ProductStockInventory[];
      }
    >();
    rows.forEach((row) => {
      if (row.stock?.isActive !== true) return;
      const key =
        row.stockObjectId || `sepidar-${row.sepidarStockId ?? row.stockTitle}`;
      const existing = groups.get(key) || {
        key,
        title: row.stockTitle || "بدون انبار",
        code: row.sepidarStockId,
        rows: [],
      };
      existing.rows.push(row);
      groups.set(key, existing);
    });
    return Array.from(groups.values()).sort((a, b) =>
      a.title.localeCompare(b.title, "fa"),
    );
  }, [rows]);
  const selectedWarehouse =
    warehouseGroups.find((group) => group.key === activeStockKey) || null;
  const visibleRows = useMemo(() => {
    const baseRows = selectedWarehouse?.rows || [];
    const term = search.trim().toLowerCase();
    if (!term) return baseRows;
    return baseRows.filter((row) =>
      [row.productName, row.productSku, row.sepidarItemId]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [search, selectedWarehouse]);
  const currentWarehouseDirtyRows = dirtyRows.filter((row) =>
    selectedWarehouse
      ? selectedWarehouse.rows.some((item) => item.objectId === row.objectId)
      : false,
  );
  const dirtyCountByWarehouse = useMemo(() => {
    const counts = new Map<string, number>();
    dirtyRows.forEach((row) => {
      const key =
        row.stockObjectId || `sepidar-${row.sepidarStockId ?? row.stockTitle}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return counts;
  }, [dirtyRows]);

  useEffect(() => {
    if (!hasDirtyChanges) return undefined;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasDirtyChanges]);

  useEffect(() => {
    if (!hasDirtyChanges) return undefined;
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank") return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      if (!window.confirm("تغییرات ذخیره‌نشده دارید. از صفحه خارج می‌شوید؟")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [hasDirtyChanges]);

  const saveChanges = async () => {
    if (!currentWarehouseDirtyRows.length) return;
    const invalidRow = currentWarehouseDirtyRows.find((row) => {
      const draft = drafts[row.objectId];
      const salesQuantity = toNumber(draft?.salesQuantity ?? "");
      return (
        draft &&
        !draft.useFullRealQuantityForSales &&
        (!Number.isFinite(salesQuantity) || salesQuantity < 0)
      );
    });
    if (invalidRow) {
      setError("موجودی فروش معتبر نیست.");
      return;
    }

    setIsSaving(true);
    setError("");
    setMessage("");
    setFailedUpdates([]);
    try {
      const result = await bulkUpdateProductStockInventory(
        currentWarehouseDirtyRows.map((row) => {
          const draft = drafts[row.objectId];
          return {
            objectId: row.objectId,
            salesQuantity: toNumber(draft?.salesQuantity ?? "0"),
            useFullRealQuantityForSales:
              draft?.useFullRealQuantityForSales ?? false,
          };
        }),
      );
      if (result.updated.length) {
        const updatedById = new Map(
          result.updated.map((inventory) => [inventory.objectId, inventory]),
        );
        setRows((current) =>
          current.map((row) => updatedById.get(row.objectId) ?? row),
        );
        setDrafts((current) => {
          const next = { ...current };
          result.updated.forEach((row) => {
            next[row.objectId] = {
              salesQuantity: String(row.salesQuantity),
              useFullRealQuantityForSales: row.useFullRealQuantityForSales,
            };
          });
          return next;
        });
      }
      setFailedUpdates(result.failed);
      const successText = `به‌روزرسانی موفق: ${formatFaDigits(
        String(result.summary.updated),
      )}`;
      const failedText = result.summary.failed
        ? `، ناموفق: ${formatFaDigits(String(result.summary.failed))}`
        : "";
      setMessage(`${successText}${failedText}`);
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSepidarSync = async () => {
    setIsSyncing(true);
    setError("");
    setMessage("");
    try {
      const result = await syncSepidarInventory();
      setSyncReport(result);
      const refreshed = await listProductStockInventory();
      setRows(refreshed);
      setMessage(`همگام‌سازی انجام شد: ${formatNumber(result.created?.length ?? 0)} رکورد جدید، ${formatNumber(result.updated.length)} به‌روزرسانی، ${formatNumber(result.unchanged.length)} بدون تغییر، ${formatNumber(result.ambiguous.length)} مبهم، ${formatNumber(result.unmapped.length)} بدون تطبیق، ${formatNumber(result.negative.length)} منفی.`);
    } catch (syncError) {
      setError(getErrorMessage(syncError));
    } finally {
      setIsSyncing(false);
    }
  };

  const isLive = rows.some((row) => row.sepidarSource);
  const sepidarStatus = sepidarSourceStatus(rows);
  const fullStockLabel = isLive ? "کل موجودی سپیدار" : "کل موجودی سریالی";

  const columns: DataTableColumn<ProductStockInventory>[] = [
    {
      key: "product",
      header: "کالا",
      cellClassName: "min-w-[240px]",
      render: (row) => {
        const isEdited = isSalesQuantityEdited(row) || isUseFullEdited(row);
        return (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-[#102034]">{row.productName || "-"}</p>
              {isEdited ? <Badge variant="warning">تغییر یافته</Badge> : null}
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              {formatFaDigits(row.productSku || "-")} · {getBrandLabel(row)}
            </p>
          </div>
        );
      },
    },
    {
      key: "sepidar",
      header: "موجودی سپیدار",
      render: (row) => <SepidarSnapshotQuantity snapshot={row} />,
    },
    {
      key: "real",
      header: "موجودی سریالی",
      render: (row) => formatNumber(row.realQuantity),
    },
    {
      key: "discrepancy",
      header: "مغایرت",
      render: (row) => <SepidarSnapshotDifference snapshot={row} />,
    },
    {
      key: "sales",
      header: "سقف فروش",
      cellClassName: "min-w-[220px]",
      render: (row) => {
        const draft = drafts[row.objectId];
        const useFull = draft?.useFullRealQuantityForSales ?? false;
        return (
          <div className="space-y-2">
            <Input
              inputMode="numeric"
              aria-label={`سقف فروش ${row.productName}`}
              value={
                useFull
                  ? String(row.useFullRealQuantityForSales ? row.salesCapacity : (isLive ? row.sepidarQuantity ?? 0 : row.realQuantity))
                  : (draft?.salesQuantity ?? "")
              }
              onChange={(event) =>
                updateDraft(row.objectId, { salesQuantity: event.target.value })
              }
              disabled={useFull}
              className={
                isSalesQuantityEdited(row)
                  ? "border-[#D89A20] bg-[#FFF8E8] focus-visible:ring-[#D89A20]"
                  : undefined
              }
            />
            <label className={`flex items-center gap-2 text-xs ${isUseFullEdited(row) ? "text-[#9A6C18]" : "text-[#536275]"}`}>
              <Switch
                checked={useFull}
                onCheckedChange={(checked) =>
                  updateDraft(row.objectId, { useFullRealQuantityForSales: checked })
                }
                aria-label={`${fullStockLabel} برای ${row.productName}`}
              />
              {fullStockLabel}
            </label>
          </div>
        );
      },
    },
    {
      key: "reserved",
      header: "رزرو",
      render: (row) => formatNumber(row.reservedQuantity),
    },
    {
      key: "available",
      header: "قابل فروش",
      render: (row) => (
        <strong className="text-[#102034]">{formatNumber(row.availableForSale)}</strong>
      ),
    },
  ];

  const selectedTotals = selectedWarehouse ? warehouseTotals(selectedWarehouse.rows) : null;

  return (
    <DashboardLayout role={role} title="موجودی فروش">
      <div className="space-y-5">
        <SectionHeader
          title="موجودی فروش و انبار"
          description="موجودی پایه فروش از سپیدار خوانده می‌شود؛ سقف فروش هر کالا را برای هر انبار تعیین کنید."
          actions={(role === "manager" || role === "support") ? <Button type="button" variant="outline" onClick={() => void handleSepidarSync()} disabled={isSyncing}>{isSyncing ? "در حال همگام‌سازی..." : "همگام‌سازی موجودی سپیدار"}</Button> : undefined}
        />
        {rows.length ? (
          <Card className="flex flex-wrap items-center gap-3 p-4 text-sm text-[#334155]">
            <Badge variant={sepidarStatus.variant} dot>{sepidarStatus.label}</Badge>
            <span className="text-[#64748B]">{sepidarStatus.hint}</span>
          </Card>
        ) : null}
        {message ? <div className="asama-banner px-4 py-3 text-sm">{message}</div> : null}
        {error ? <InlineErrorMessage message={error} /> : null}
        {syncReport ? <SepidarSyncReport report={syncReport} /> : null}
        {failedUpdates.length ? (
          <Card className="border-[#EBCACA] bg-[#FFF4F4] p-4 text-sm text-[#9C3B3B]">
            <p className="font-semibold">خطا در برخی ردیف‌ها</p>
            <ul className="mt-2 space-y-1">
              {failedUpdates.map((failure, index) => (
                <li key={`${failure.objectId ?? "missing"}-${index}`}>
                  {failure.objectId || "-"}: {failure.message || failure.code}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {isLoading ? (
          <LoadingState title="در حال دریافت موجودی کالا و انبار" />
        ) : rows.length ? (
          <>
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#102034]">انبارها</h2>
                  <p className="mt-1 text-sm text-[#64748B]">یک انبار را انتخاب کنید تا کالاهای آن نمایش داده شود.</p>
                </div>
                <Badge variant="neutral">{formatNumber(warehouseGroups.length)} انبار</Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {warehouseGroups.map((group) => {
                  const selected = selectedWarehouse?.key === group.key;
                  const dirtyCount = dirtyCountByWarehouse.get(group.key) ?? 0;
                  const totals = warehouseTotals(group.rows);
                  return (
                    <button
                      key={group.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setActiveStockKey((current) => (current === group.key ? "" : group.key));
                        setSearch("");
                      }}
                      className={`rounded-xl border p-4 text-right transition ${selected ? "border-[#21446E] bg-[#F2F7FC] shadow-sm" : "border-[#E5E7EB] bg-white hover:border-[#9DB5CE]"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-[#102034]">{group.title}</span>
                        <div className="flex items-center gap-2">
                          {dirtyCount ? <Badge variant="warning">{formatFaDigits(String(dirtyCount))} تغییر</Badge> : null}
                          <Badge variant={selected ? "brand" : "neutral"}>{formatNumber(group.rows.length)} کالا</Badge>
                        </div>
                      </div>
                      {group.code ? <p className="mt-1 text-xs text-[#64748B]">کد انبار: {formatFaDigits(String(group.code))}</p> : null}
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <span className="rounded-lg bg-[#F7F9FC] px-3 py-2 text-[#64748B]">سپیدار: <strong className="text-[#102034]">{totals.sepidarQuantity == null ? "-" : formatNumber(totals.sepidarQuantity)}</strong></span>
                        <span className="rounded-lg bg-[#F7F9FC] px-3 py-2 text-[#64748B]">قابل فروش: <strong className="text-[#102034]">{formatNumber(totals.availableForSale)}</strong></span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>

            {selectedWarehouse && selectedTotals ? (
              <section className="space-y-4">
                <Card className="p-5">
                  <h2 className="mb-4 text-lg font-bold text-[#102034]">خلاصه موجودی {selectedWarehouse.title}</h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {([
                      ["موجودی سپیدار", selectedTotals.sepidarQuantity == null ? "-" : formatNumber(selectedTotals.sepidarQuantity)],
                      ["موجودی سریالی", formatNumber(selectedTotals.realQuantity)],
                      ["رزرو شده", formatNumber(selectedTotals.reservedQuantity)],
                      ["قابل فروش", formatNumber(selectedTotals.availableForSale)],
                    ] as const).map(([label, value]) => (
                      <div key={label} className="rounded-xl border border-[#E5E7EB] bg-[#FBFCFE] p-4">
                        <p className="text-sm text-[#64748B]">{label}</p>
                        <p className="mt-2 text-2xl font-bold text-[#102034]">{value}</p>
                      </div>
                    ))}
                  </div>
                </Card>
                <Card className="sticky top-3 z-20 flex flex-col gap-3 p-4 md:flex-row md:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-[#6CAE75]" />
                    <Input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="جستجوی نام یا کد کالا"
                      className="pr-10"
                    />
                  </div>
                  <span className="text-sm text-[#64748B]">
                    {currentWarehouseDirtyRows.length
                      ? `${formatFaDigits(String(currentWarehouseDirtyRows.length))} تغییر ذخیره‌نشده`
                      : "همه تغییرات ذخیره شده‌اند"}
                  </span>
                  <Button
                    type="button"
                    onClick={saveChanges}
                    disabled={!currentWarehouseDirtyRows.length || isSaving}
                  >
                    <Save className="size-4" />
                    {isSaving ? "در حال ذخیره..." : "ذخیره تغییرات"}
                  </Button>
                </Card>
                {visibleRows.length ? (
                  <DataTable
                    pageSize={50}
                    columns={columns}
                    rows={visibleRows}
                    rowKey={(row) => row.objectId}
                  />
                ) : (
                  <EmptyState
                    title="کالایی در این انبار پیدا نشد"
                    description="عبارت جستجو را تغییر دهید یا انبار دیگری انتخاب کنید."
                  />
                )}
              </section>
            ) : null}
          </>
        ) : (
          <EmptyState
            title="موجودی کالا و انبار ثبت نشده است"
            description="پس از همگام‌سازی انبارها و ورود کالا، موجودی‌ها اینجا نمایش داده می‌شوند."
          />
        )}
      </div>
    </DashboardLayout>
  );
}

// Totals for one warehouse. The Sepidar total is shown only when every row
// has a Sepidar value, so a partial sum is never presented as the whole.
function warehouseTotals(rows: ProductStockInventory[]) {
  const sum = (pick: (row: ProductStockInventory) => number) => rows.reduce((total, row) => total + pick(row), 0);
  const allSepidar = rows.length > 0 && rows.every((row) => typeof row.sepidarQuantity === "number");
  return {
    sepidarQuantity: allSepidar ? sum((row) => row.sepidarQuantity ?? 0) : null,
    realQuantity: sum((row) => row.realQuantity),
    reservedQuantity: sum((row) => row.reservedQuantity),
    availableForSale: sum((row) => row.availableForSale),
  };
}

function sepidarSourceStatus(rows: ProductStockInventory[]): { label: string; hint: string; variant: "success" | "warning" | "neutral" } {
  const sources = rows.map((row) => row.sepidarSource).filter(Boolean);
  if (!sources.length) {
    return { label: "سپیدار: آخرین همگام‌سازی", variant: "neutral", hint: "خواندن زنده سپیدار روشن نیست؛ اعداد سپیدار از آخرین همگام‌سازی دستی هستند و فروش بر پایه موجودی سریالی است." };
  }
  const stale = sources.filter((source) => source === "last_known" || source === "unavailable").length;
  if (stale) {
    return { label: "سپیدار: بخشی در دسترس نیست", variant: "warning", hint: `برای ${formatNumber(stale)} کالا سپیدار پاسخ نداد و آخرین مقدار خوانده‌شده یا هیچ مقداری نمایش داده می‌شود.` };
  }
  return { label: "سپیدار: زنده", variant: "success", hint: "موجودی سپیدار هنگام باز شدن صفحه از سپیدار خوانده شده و پایه فروش است." };
}

export default function SupportProductStockInventoryPage() {
  return <ProductStockInventoryPage role="support" />;
}
