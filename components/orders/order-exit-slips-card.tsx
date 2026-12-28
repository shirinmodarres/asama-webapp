"use client";

import { useState } from "react";
import { ConfirmationModal } from "@/components/manager/confirmation-modal";
import { FieldError } from "@/components/shared/field-error";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/api/api-error";
import { canCancelExitSlip, canCloseOrderRemaining, exitSlipStatusLabel } from "@/lib/domain/exit-slip-cancellation";
import type { Order, OrderExitSlipSummary } from "@/lib/models/order.model";
import { closeOrderRemaining } from "@/lib/services/order.service";
import { cancelExitSlip } from "@/lib/services/warehouse.service";
import { formatJalaliDate } from "@/lib/utils/date-format";
import { formatFaDigits } from "@/lib/utils/number-format";

interface OrderExitSlipsCardProps {
  order: Order;
  canCancel: boolean;
  onChanged: (message: string) => void;
}

type PendingAction = { kind: "cancel"; slip: OrderExitSlipSummary } | { kind: "close" };

export function OrderExitSlipsCard({ order, canCancel, onChanged }: OrderExitSlipsCardProps) {
  const [action, setAction] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!order.exitSlips.length) return null;

  const close = () => {
    if (busy) return;
    setAction(null);
    setReason("");
    setReasonError("");
    setError("");
  };

  const confirm = async () => {
    if (!action) return;
    if (!reason.trim()) {
      setReasonError(action.kind === "close" ? "علت بستن را وارد کنید." : "علت ابطال را وارد کنید.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (action.kind === "cancel") await cancelExitSlip(action.slip.objectId, reason);
      else await closeOrderRemaining(order.objectId, reason);
      const message = action.kind === "close"
        ? "باقی‌مانده سفارش بسته شد و رزرو آن دوباره قابل فروش است."
        : "حواله ابطال شد و کالاها به موجودی برگشتند.";
      setBusy(false);
      close();
      onChanged(message);
    } catch (actionError) {
      setError(getErrorMessage(actionError));
      setBusy(false);
    }
  };

  return (
    <section dir="rtl" className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-[#1F3A5F]">حواله‌های خروج</h3>
        {canCancel && canCloseOrderRemaining(order) ? (
          <Button type="button" variant="outline" onClick={() => setAction({ kind: "close" })}>
            بستن باقی‌مانده سفارش
          </Button>
        ) : null}
      </div>
      <ul className="mt-4 divide-y divide-[#E5E7EB]">
        {order.exitSlips.map((slip) => (
          <li key={slip.objectId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <bdi className="font-medium">{formatFaDigits(slip.slipCode) || "—"}</bdi>
                <Badge variant={slip.status === "cancelled" ? "destructive" : "neutral"}>
                  {exitSlipStatusLabel(slip)}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">صدور: {formatJalaliDate(slip.issuedAt, "—")}</p>
              {slip.status === "cancelled" ? (
                <p className="text-xs text-muted-foreground">
                  ابطال {slip.cancelledByName ? `توسط ${slip.cancelledByName}` : ""} در {formatJalaliDate(slip.cancelledAt, "—")}
                  {slip.cancelReason ? ` — ${slip.cancelReason}` : ""}
                </p>
              ) : null}
            </div>
            {canCancel && canCancelExitSlip(order, slip) ? (
              <Button type="button" variant="outline" onClick={() => setAction({ kind: "cancel", slip })}>
                ابطال حواله
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      <ConfirmationModal
        open={action !== null}
        title={action?.kind === "close" ? "بستن باقی‌مانده سفارش" : "ابطال حواله خروج"}
        message={action?.kind === "close"
          ? "باقی‌مانده این سفارش خارج نمی‌شود: رزرو آن آزاد و دوباره قابل فروش می‌شود و سفارش کامل‌شده حساب می‌شود. حواله‌های صادرشده تغییری نمی‌کنند."
          : "کالاهای این حواله به موجودی برمی‌گردند و تعداد آن‌ها دوباره قابل فروش می‌شود. فاکتور داخلی این حواله هم لغو می‌شود. فقط وقتی ابطال کنید که فاکتور در سپیدار ثبت نشده و کالا در انبار است."}
        confirmText={action?.kind === "close" ? "بستن باقی‌مانده" : "ابطال حواله"}
        tone="danger"
        busy={busy}
        onCancel={close}
        onConfirm={() => void confirm()}
      >
        <label className="grid gap-2 text-sm font-medium text-[#334155]">
          <span>{action?.kind === "close" ? "علت بستن" : "علت ابطال"}</span>
          <Textarea
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError("");
            }}
            rows={3}
            disabled={busy}
          />
          <FieldError message={reasonError} />
        </label>
        {error ? <div className="mt-3"><InlineErrorMessage message={error} /></div> : null}
      </ConfirmationModal>
    </section>
  );
}
