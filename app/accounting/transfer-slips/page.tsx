"use client";

import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { ConfirmationModal } from "@/components/manager/confirmation-modal";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { LoadingState } from "@/components/shared/loading-state";
import { PageErrorMessage } from "@/components/shared/page-error-message";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/api/api-error";
import { formatDateTime } from "@/lib/expert/utils";
import type { TransferSlipAwaitingSepidar } from "@/lib/models/transfer-slip-sepidar.model";
import {
  listTransferSlipsAwaitingSepidar,
  markTransferSlipRecordedInSepidar,
} from "@/lib/services/transfer-slip-sepidar.service";
import { formatFaDigits, formatFaNumber } from "@/lib/utils/number-format";

export default function TransferSlipsAwaitingSepidarPage() {
  const [slips, setSlips] = useState<TransferSlipAwaitingSepidar[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState<TransferSlipAwaitingSepidar | null>(null);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let isMounted = true;
    listTransferSlipsAwaitingSepidar()
      .then((data) => {
        if (isMounted) setSlips(data);
      })
      .catch((loadError) => {
        if (isMounted) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const close = () => {
    if (busy) return;
    setTarget(null);
    setActionError("");
  };

  const confirm = async () => {
    if (!target) return;
    setBusy(true);
    setActionError("");
    try {
      await markTransferSlipRecordedInSepidar(target.objectId);
      setSlips((current) => current.filter((slip) => slip.objectId !== target.objectId));
      setNotice(`حواله انتقال ${formatFaDigits(target.slipCode)} ثبت‌شده در سپیدار علامت خورد.`);
      setBusy(false);
      setTarget(null);
    } catch (markError) {
      setActionError(getErrorMessage(markError));
      setBusy(false);
    }
  };

  const columns: DataTableColumn<TransferSlipAwaitingSepidar>[] = [
    { key: "slipCode", header: "شماره حواله انتقال", render: (row) => <bdi>{formatFaDigits(row.slipCode) || "—"}</bdi> },
    { key: "route", header: "از انبار ← به انبار", render: (row) => `${row.sourceStockTitle || "—"} ← ${row.destinationStockTitle || "—"}` },
    {
      key: "items",
      header: "کالاها",
      render: (row) => (
        <ul className="space-y-1">
          {row.items.map((item, index) => (
            <li key={`${item.productObjectId ?? index}`}>
              {item.productName || "—"}
              {item.productCode ? <bdi className="mx-1 text-xs text-muted-foreground">{formatFaDigits(item.productCode)}</bdi> : null}
              <span className="text-muted-foreground"> × {formatFaNumber(item.quantity)}</span>
            </li>
          ))}
        </ul>
      ),
    },
    { key: "quantity", header: "تعداد کل", render: (row) => formatFaNumber(row.quantity) },
    { key: "executedAt", header: "تاریخ صدور", render: (row) => formatDateTime(row.executedAt) },
    { key: "executedBy", header: "صادرکننده", render: (row) => row.executedByName || "—" },
    {
      key: "action",
      header: "عملیات",
      render: (row) => (
        <Button type="button" onClick={() => setTarget(row)}>
          ثبت در سپیدار شد
        </Button>
      ),
    },
  ];

  return (
    <DashboardLayout role="finance" title="حواله‌های انتقال در انتظار ثبت در سپیدار">
      <p className="text-sm leading-7 text-[#475569]">
        این حواله‌ها در انبار صادر شده‌اند. پس از ثبت هر انتقال در سپیدار، «ثبت در سپیدار شد» را بزنید تا
        موجودی قابل فروش انبار مبدأ درست شود.
      </p>
      {notice ? (
        <div role="status" className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-sm text-[#166534]">{notice}</div>
      ) : null}

      {isLoading ? (
        <LoadingState title="در حال دریافت حواله‌های انتقال" />
      ) : error ? (
        <PageErrorMessage title="دریافت حواله‌های انتقال انجام نشد" message={error} />
      ) : slips.length ? (
        <DataTable columns={columns} rows={slips} rowKey={(row) => row.objectId} />
      ) : (
        <EmptyState title="حواله انتقالی در انتظار ثبت نیست" description="همه حواله‌های انتقال در سپیدار ثبت شده‌اند." />
      )}

      <ConfirmationModal
        open={target !== null}
        title="ثبت در سپیدار"
        message={`آیا انتقال ${formatFaDigits(target?.slipCode ?? "")} را در سپیدار ثبت کرده‌اید؟ فقط بعد از ثبت در سپیدار تأیید کنید.`}
        confirmText="بله، ثبت شده است"
        busy={busy}
        onCancel={close}
        onConfirm={() => void confirm()}
      >
        {actionError ? <InlineErrorMessage message={actionError} /> : null}
      </ConfirmationModal>
    </DashboardLayout>
  );
}
