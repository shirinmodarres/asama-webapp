"use client";

import { useEffect, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { LoadingState } from "@/components/shared/loading-state";
import { SectionHeader } from "@/components/shared/section-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { httpClient } from "@/lib/api/http-client";
import { getErrorMessage } from "@/lib/api/api-error";
import { formatDateTime } from "@/lib/expert/utils";
import { formatFaDigits } from "@/lib/utils/number-format";

type Customer = { id: string; type: "temporary" | "account"; name: string | null; mobile: string; verification: "unverified" | "unknown"; createdAt: string | null; lastActivityAt: string | null; orderCount: number };
type Page = { items: Customer[]; total: number; pageSize: number };
const date = (value: string | null) => value ? formatDateTime(value) : "—";

export function StorefrontCustomers() {
  const [type, setType] = useState("temporary");
  const [search, setSearch] = useState("");
  const [mobile, setMobile] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ type, page: String(page), mobile });
    httpClient.get<Page>(`/api/admin/shop/customers?${params}`).then((result) => { if (active) setData(result); }).catch((failure) => { if (active) { setData(null); setError(getErrorMessage(failure)); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type, page, mobile]);
  const columns: DataTableColumn<Customer>[] = [
    { key: "name", header: "نام", render: (row) => row.name || "—" },
    { key: "mobile", header: "موبایل", render: (row) => formatFaDigits(row.mobile) || "—" },
    { key: "verification", header: "تأیید تلفن", render: (row) => <Badge variant="warning">{row.verification === "unverified" ? "تأیید نشده" : "نامشخص"}</Badge> },
    { key: "created", header: "تاریخ ثبت", render: (row) => date(row.createdAt) },
    { key: "activity", header: "آخرین فعالیت", render: (row) => date(row.lastActivityAt) },
    { key: "orders", header: "تعداد سفارش", render: (row) => formatFaDigits(row.orderCount) },
    { key: "details", header: "جزئیات", render: (row) => <Button size="sm" variant="outline" onClick={() => setSelected(row)}>نمایش</Button> },
  ];
  return <section className="space-y-4" dir="rtl">
    <SectionHeader title="مشتریان سایت" description="ثبت‌نام‌های موقت و حساب‌های قبلی به صورت جداگانه نمایش داده می‌شوند." />
    <Card className="flex flex-wrap items-end gap-3 p-4">
      <label className="grid min-w-48 flex-1 gap-2 text-sm"><span>شماره موبایل</span><Input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { if (page !== 1 || mobile !== search) { setLoading(true); setError(""); setSelected(null); setPage(1); setMobile(search); } } }} /></label>
      <Button type="button" onClick={() => { if (page !== 1 || mobile !== search) { setLoading(true); setError(""); setSelected(null); setPage(1); setMobile(search); } }}>جستجو</Button>
      <label className="grid min-w-52 gap-2 text-sm"><span>وضعیت تأیید تلفن</span><SearchableSelect value={type} onValueChange={(value) => { if (type !== value || page !== 1) { setLoading(true); setError(""); setSelected(null); setType(value); setPage(1); } }} options={[{ value: "temporary", label: "تأیید نشده (موقت)" }, { value: "account", label: "نامشخص (حساب‌های قبلی)" }]} placeholder="انتخاب وضعیت" searchPlaceholder="جستجو" emptyMessage="گزینه‌ای پیدا نشد" /></label>
    </Card>
    {error && <InlineErrorMessage message={error} />}
    {loading ? <LoadingState title="در حال دریافت مشتریان سایت" /> : data?.items.length ? <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} /> : !error && <EmptyState title="مشتری‌ای پیدا نشد" description="فیلتر یا شماره موبایل را تغییر دهید." />}
    {data && <div className="flex items-center gap-3"><Button type="button" variant="outline" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setSelected(null); setPage(page - 1); }}>قبلی</Button><span className="text-sm">صفحه {formatFaDigits(page)} · {formatFaDigits(data.total)} مورد</span><Button type="button" variant="outline" disabled={page * data.pageSize >= data.total || loading} onClick={() => { setLoading(true); setSelected(null); setPage(page + 1); }}>بعدی</Button></div>}
    {selected && <Card className="space-y-2 p-5"><div className="flex items-center justify-between"><h3 className="font-semibold">جزئیات مشتری</h3><Button size="sm" variant="outline" onClick={() => setSelected(null)}>بستن</Button></div><p>نام: {selected.name || "—"}</p><p>موبایل: {formatFaDigits(selected.mobile) || "—"}</p><p>وضعیت تلفن: {selected.verification === "unverified" ? "تأیید نشده" : "نامشخص"}</p><p>ثبت: {date(selected.createdAt)}</p><p>آخرین فعالیت: {date(selected.lastActivityAt)}</p><p>سفارش‌ها: {formatFaDigits(selected.orderCount)}</p>{selected.type === "temporary" && <p className="text-sm">این ثبت‌نام به هیچ حساب یا سفارشی متصل نیست.</p>}</Card>}
  </section>;
}
