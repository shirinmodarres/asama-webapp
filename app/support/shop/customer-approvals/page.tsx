"use client";

import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { LoadingState } from "@/components/shared/loading-state";
import { SectionHeader } from "@/components/shared/section-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { SummaryCard } from "@/components/ui/summary-card";
import { Textarea } from "@/components/ui/textarea";
import { httpClient } from "@/lib/api/http-client";
import { getErrorMessage } from "@/lib/api/api-error";
import { formatDateTime } from "@/lib/expert/utils";
import { formatFaDigits } from "@/lib/utils/number-format";

type Status = "pending" | "approved" | "rejected" | "revoked";
type Action = "approve" | "reject" | "revoke";
type Event = { action: Action; fromStatus: Status; toStatus: Status; reason: string; actorName: string; actorUserId: string; at: string };
type Registration = { id: string; name: string | null; mobile: string; createdAt: string | null; approvalStatus: Status; history?: Event[] };
type Result = { items: Registration[]; total: number; pageSize: number; counts: Record<Status, number> };
const labels: Record<Status, string> = { pending: "در انتظار بررسی", approved: "تأیید شده", rejected: "رد شده", revoked: "تأیید لغو شده" };
const actionLabels: Record<Action, string> = { approve: "تأیید", reject: "رد", revoke: "لغو تأیید" };

export default function CustomerApprovalsPage() {
  const [data, setData] = useState<Result | null>(null);
  const [search, setSearch] = useState("");
  const [mobile, setMobile] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Registration | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ status, mobile, page: String(page) });
    httpClient.get<Result>(`/api/admin/shop/customer-approvals?${params}`).then((value) => { if (active) setData(value); }).catch((failure) => { if (active) { setData(null); setError(getErrorMessage(failure)); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, mobile, page, version]);
  async function openDetails(row: Registration, nextAction: Action | null = null) {
    setSelected(null); setAction(nextAction); setReason(""); setDialogError(""); setDialogLoading(true); setDialogOpen(true);
    try { setSelected(await httpClient.get<Registration>(`/api/admin/shop/customer-approvals/${encodeURIComponent(row.id)}`)); }
    catch (failure) { setDialogError(getErrorMessage(failure)); }
    finally { setDialogLoading(false); }
  }
  async function submit() {
    if (!selected || !action || !reason.trim() || dialogLoading) return;
    setDialogLoading(true); setDialogError("");
    try {
      const updated = await httpClient.post<Registration>(`/api/admin/shop/customer-approvals/${encodeURIComponent(selected.id)}/actions`, { action, reason });
      setSelected(updated); setAction(null); setReason(""); setLoading(true); setError(""); setVersion((value) => value + 1);
    } catch (failure) { setDialogError(getErrorMessage(failure)); }
    finally { setDialogLoading(false); }
  }
  const columns: DataTableColumn<Registration>[] = [
    { key: "name", header: "نام", render: (row) => row.name || "—" },
    { key: "mobile", header: "موبایل", render: (row) => formatFaDigits(row.mobile) || "—" },
    { key: "created", header: "تاریخ ثبت", render: (row) => row.createdAt ? formatDateTime(row.createdAt) : "—" },
    { key: "status", header: "وضعیت بررسی", render: (row) => <Badge variant={row.approvalStatus === "approved" ? "success" : row.approvalStatus === "rejected" ? "destructive" : "warning"}>{labels[row.approvalStatus]}</Badge> },
    { key: "actions", header: "عملیات", render: (row) => <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void openDetails(row)}>سوابق</Button>{row.approvalStatus !== "approved" && <Button size="sm" onClick={() => void openDetails(row, "approve")}>تأیید</Button>}{row.approvalStatus !== "rejected" && <Button size="sm" variant="outline" onClick={() => void openDetails(row, "reject")}>رد</Button>}{row.approvalStatus === "approved" && <Button size="sm" variant="outline" onClick={() => void openDetails(row, "revoke")}>لغو تأیید</Button>}</div> },
  ];
  return <DashboardLayout role="support" title="تأیید مشتریان">
    <div dir="rtl" className="space-y-5">
      <SectionHeader title="تأیید مشتریان" description="بررسی اداری ثبت‌نام‌های موقت مستقل از تأیید شماره تلفن است و دسترسی به حساب یا ثبت سفارش ایجاد نمی‌کند." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{(Object.keys(labels) as Status[]).map((key) => <SummaryCard key={key} label={labels[key]} value={data ? formatFaDigits(data.counts[key]) : "—"} hint="ثبت‌نام موقت" />)}</div>
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <label className="grid min-w-48 flex-1 gap-2 text-sm"><span>جستجوی شماره موبایل</span><Input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (mobile !== search || page !== 1)) { setLoading(true); setError(""); setPage(1); setMobile(search); } }} /></label>
        <Button type="button" onClick={() => { if (mobile !== search || page !== 1) { setLoading(true); setError(""); setPage(1); setMobile(search); } }}>جستجو</Button>
        <label className="grid min-w-52 gap-2 text-sm"><span>وضعیت بررسی</span><SearchableSelect value={status} onValueChange={(value) => { if (value !== status || page !== 1) { setLoading(true); setError(""); setPage(1); setStatus(value); } }} options={[{ value: "all", label: "همه وضعیت‌ها" }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} placeholder="انتخاب وضعیت" searchPlaceholder="جستجو" emptyMessage="گزینه‌ای پیدا نشد" /></label>
      </Card>
      {error && <InlineErrorMessage message={error} />}
      {loading ? <LoadingState title="در حال دریافت ثبت‌نام‌ها" /> : data?.items.length ? <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} /> : !error && <EmptyState title="ثبت‌نامی پیدا نشد" description="فیلترها را تغییر دهید." />}
      {data && <div className="flex items-center gap-3"><Button type="button" variant="outline" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }}>قبلی</Button><span className="text-sm">صفحه {formatFaDigits(page)} · {formatFaDigits(data.total)} مورد</span><Button type="button" variant="outline" disabled={loading || page * data.pageSize >= data.total} onClick={() => { setLoading(true); setPage(page + 1); }}>بعدی</Button></div>}
    </div>
    <Dialog open={dialogOpen} onOpenChange={(open) => { if (!dialogLoading) setDialogOpen(open); }}><DialogContent dir="rtl"><DialogHeader><DialogTitle>{action ? `${actionLabels[action]} ثبت‌نام` : "سوابق بررسی"}</DialogTitle><DialogDescription>این بررسی شماره تلفن را تأیید نمی‌کند.</DialogDescription></DialogHeader>
      {dialogError && <InlineErrorMessage message={dialogError} />}
      {dialogLoading && !selected && <LoadingState title="در حال دریافت سوابق" />}
      {selected && <><p className="text-sm">موبایل: {formatFaDigits(selected.mobile)} · وضعیت: {labels[selected.approvalStatus]}</p>
        {action && <label className="grid gap-2 text-sm"><span>دلیل عملیات (الزامی)</span><Textarea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} /></label>}
        <div className="space-y-2"><h3 className="text-sm font-bold">تاریخچه عملیات</h3>{selected.history?.length ? [...selected.history].reverse().map((entry, index) => <div key={`${entry.at}-${index}`} className="rounded-lg border border-[#DCE4EC] p-3 text-sm leading-7"><p>{actionLabels[entry.action]} · {entry.actorName || entry.actorUserId} · {formatDateTime(entry.at)}</p><p>{entry.reason}</p></div>) : <p className="text-sm">سابقه‌ای ثبت نشده است.</p>}</div>
        {action && <DialogFooter><Button type="button" disabled={!reason.trim() || dialogLoading} onClick={() => void submit()}>{dialogLoading ? "در حال ثبت..." : `ثبت ${actionLabels[action]}`}</Button></DialogFooter>}</>}
    </DialogContent></Dialog>
  </DashboardLayout>;
}
