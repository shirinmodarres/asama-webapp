"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ShopImageUpload } from "@/components/shop/shop-image-upload";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { LoadingState } from "@/components/shared/loading-state";
import { SectionHeader } from "@/components/shared/section-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/api/api-error";
import { httpClient } from "@/lib/api/http-client";
import { listWebsiteBrands, listWebsiteCategories } from "@/lib/services/shop-admin.service";
import type { WebsiteBrand, WebsiteCategory } from "@/lib/models/shop.model";

type Section = { id: string; visible: boolean; order: number };
type Hero = { desktopImage: string; mobileImage: string; href: string; order: number; active: boolean };
type Promotion = { image: string; href: string; placement: string; order: number; active: boolean };
type CategoryOption = { id: string; visible: boolean; order: number; icon: string };
type BrandOption = { id: string; visible: boolean; order: number };
type Config = { sections: Section[]; heroes: Hero[]; promotions: Promotion[]; categories: CategoryOption[]; brands: BrandOption[] };
const labels: Record<string, string> = { hero: "بنر اصلی", categories: "دسته‌بندی‌ها", brands: "برندها", products: "جدیدترین محصولات", promotions: "بنرهای تبلیغاتی", magazine: "مجله", benefits: "مزایای خرید" };
const icons: Record<string, string> = { appliance: "لوازم خانگی", vacuum: "جاروبرقی", fan: "پنکه", blender: "مخلوط‌کن", kettle: "کتری", iron: "اتو" };

export default function HomepageManagement() {
  const [config, setConfig] = useState<Config | null>(null);
  const [categories, setCategories] = useState<WebsiteCategory[]>([]);
  const [brands, setBrands] = useState<WebsiteBrand[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [uploads, setUploads] = useState(0);
  const onUploadingChange = (active: boolean) => setUploads((count) => count + (active ? 1 : -1));
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    let mounted = true;
    Promise.all([httpClient.get<Config>("/api/admin/shop/homepage"), listWebsiteCategories(), listWebsiteBrands()])
      .then(([data, categoryData, brandData]) => { if (mounted) { setConfig(data); setCategories(categoryData); setBrands(brandData); } })
      .catch((cause) => { if (mounted) setError(getErrorMessage(cause)); });
    return () => { mounted = false; };
  }, []);
  const save = async () => {
    if (!config) return;
    setSaving(true); setError(""); setMessage("");
    try { setConfig(await httpClient.put<Config>("/api/admin/shop/homepage", config)); setMessage("تنظیمات ذخیره شد."); }
    catch (cause) { setError(getErrorMessage(cause)); }
    finally { setSaving(false); }
  };
  const patch = <K extends keyof Config>(key: K, value: Config[K]) => setConfig((current) => current ? { ...current, [key]: value } : current);
  if (!config) return <DashboardLayout role="support" title="مدیریت صفحه اصلی"><SectionHeader title="مدیریت صفحه اصلی" />{error ? <InlineErrorMessage message={error} /> : <LoadingState title="در حال دریافت تنظیمات" />}</DashboardLayout>;

  const sectionColumns: DataTableColumn<Section>[] = [
    { key: "title", header: "بخش", render: (row) => labels[row.id] },
    { key: "visible", header: "نمایش", render: (row) => <Check label={`نمایش ${labels[row.id]}`} checked={row.visible} onChange={(visible) => patch("sections", config.sections.map((item) => item.id === row.id ? { ...item, visible } : item))} /> },
    { key: "order", header: "ترتیب نمایش", render: (row) => <Order label={`ترتیب ${labels[row.id]}`} value={row.order} onChange={(order) => patch("sections", config.sections.map((item) => item.id === row.id ? { ...item, order } : item))} /> },
  ];
  const categorySetting = (row: WebsiteCategory) => config.categories.find((item) => item.id === row.objectId) ?? { id: row.objectId, visible: true, order: categories.indexOf(row), icon: "appliance" };
  const updateCategory = (row: WebsiteCategory, value: Partial<CategoryOption>) => { const setting = categorySetting(row); patch("categories", [...config.categories.filter((item) => item.id !== setting.id), { ...setting, ...value }]); };
  const categoryColumns: DataTableColumn<WebsiteCategory>[] = [
    { key: "title", header: "عنوان", render: (row) => row.title },
    { key: "visible", header: "نمایش", render: (row) => <Check label={`نمایش ${row.title}`} checked={categorySetting(row).visible} onChange={(visible) => updateCategory(row, { visible })} /> },
    { key: "icon", header: "آیکون", render: (row) => <Select value={categorySetting(row).icon} onValueChange={(icon) => updateCategory(row, { icon })}><SelectTrigger aria-label={`آیکون ${row.title}`} className="w-44"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(icons).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}</SelectContent></Select> },
    { key: "order", header: "ترتیب نمایش", render: (row) => <Order label={`ترتیب ${row.title}`} value={categorySetting(row).order} onChange={(order) => updateCategory(row, { order })} /> },
  ];
  const brandSetting = (row: WebsiteBrand) => config.brands.find((item) => item.id === row.objectId) ?? { id: row.objectId, visible: true, order: brands.indexOf(row) };
  const updateBrand = (row: WebsiteBrand, value: Partial<BrandOption>) => { const setting = brandSetting(row); patch("brands", [...config.brands.filter((item) => item.id !== setting.id), { ...setting, ...value }]); };
  const brandColumns: DataTableColumn<WebsiteBrand>[] = [
    { key: "title", header: "عنوان", render: (row) => row.title },
    { key: "visible", header: "نمایش", render: (row) => <Check label={`نمایش ${row.title}`} checked={brandSetting(row).visible} onChange={(visible) => updateBrand(row, { visible })} /> },
    { key: "order", header: "ترتیب نمایش", render: (row) => <Order label={`ترتیب ${row.title}`} value={brandSetting(row).order} onChange={(order) => updateBrand(row, { order })} /> },
  ];
  return <DashboardLayout role="support" title="مدیریت صفحه اصلی"><div dir="rtl" className="space-y-5">
    <SectionHeader title="مدیریت صفحه اصلی" description="بنرها، ترتیب و نمایش بخش‌های فروشگاه را مدیریت کنید. محصولات و مقالات به صورت خودکار نمایش داده می‌شوند." actions={<Button type="button" onClick={save} disabled={saving || uploads > 0}>{saving ? "در حال ذخیره..." : "ذخیره تنظیمات"}</Button>} />
    {error && <InlineErrorMessage message={error} />}{message && <p role="status" className="text-sm font-medium text-[#315D3D]">{message}</p>}
    <h2 className="text-base font-semibold text-[#102034]">ترتیب و نمایش بخش‌ها</h2><DataTable columns={sectionColumns} rows={config.sections} rowKey={(row) => row.id} />
    <Card><CardHeader><CardTitle>بنرهای اصلی</CardTitle></CardHeader><CardContent className="space-y-5">{config.heroes.map((hero, index) => <Card key={index} className="p-5"><div className="grid gap-5 md:grid-cols-2"><ShopImageUpload mediaType="hero" label="تصویر دسکتاپ" value={hero.desktopImage} onUploadingChange={onUploadingChange} onChange={(value) => setConfig((current) => current && ({ ...current, heroes: current.heroes.map((x, i) => i === index ? { ...x, desktopImage: value, active: value ? x.active : false } : x) }))} /><ShopImageUpload mediaType="hero" label="تصویر موبایل" value={hero.mobileImage} onUploadingChange={onUploadingChange} onChange={(value) => setConfig((current) => current && ({ ...current, heroes: current.heroes.map((x, i) => i === index ? { ...x, mobileImage: value, active: value ? x.active : false } : x) }))} /><Field label="نشانی مقصد"><Input dir="ltr" value={hero.href} onChange={(e) => patch("heroes", config.heroes.map((x, i) => i === index ? { ...x, href: e.target.value } : x))} /></Field><OrderActive value={hero} onChange={(v) => patch("heroes", config.heroes.map((x, i) => i === index ? { ...x, ...v } : x))} /></div><Button type="button" variant="outline" className="mt-5" disabled={uploads > 0} onClick={() => patch("heroes", config.heroes.filter((_, i) => i !== index))}>حذف</Button></Card>)}<Button type="button" variant="outline" onClick={() => patch("heroes", [...config.heroes, { desktopImage: "", mobileImage: "", href: "", order: config.heroes.length, active: false }])}>افزودن بنر</Button></CardContent></Card>
    <Card><CardHeader><CardTitle>بنرهای تبلیغاتی</CardTitle></CardHeader><CardContent className="space-y-5">{config.promotions.map((banner, index) => <Card key={index} className="p-5"><div className="grid gap-5 md:grid-cols-2"><ShopImageUpload mediaType="promotions" label="تصویر" value={banner.image} onUploadingChange={onUploadingChange} onChange={(value) => setConfig((current) => current && ({ ...current, promotions: current.promotions.map((x, i) => i === index ? { ...x, image: value, active: value ? x.active : false } : x) }))} /><Field label="نشانی مقصد"><Input dir="ltr" value={banner.href} onChange={(e) => patch("promotions", config.promotions.map((x, i) => i === index ? { ...x, href: e.target.value } : x))} /></Field><Field label="جایگاه"><Select value={banner.placement} onValueChange={(placement) => patch("promotions", config.promotions.map((x, i) => i === index ? { ...x, placement } : x))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="start">راست</SelectItem><SelectItem value="end">چپ</SelectItem></SelectContent></Select></Field><OrderActive value={banner} onChange={(v) => patch("promotions", config.promotions.map((x, i) => i === index ? { ...x, ...v } : x))} /></div><Button type="button" variant="outline" className="mt-5" disabled={uploads > 0} onClick={() => patch("promotions", config.promotions.filter((_, i) => i !== index))}>حذف</Button></Card>)}<Button type="button" variant="outline" onClick={() => patch("promotions", [...config.promotions, { image: "", href: "", placement: "start", order: config.promotions.length, active: false }])}>افزودن بنر</Button></CardContent></Card>
    <h2 className="text-base font-semibold text-[#102034]">دسته‌بندی‌ها</h2><DataTable columns={categoryColumns} rows={categories} rowKey={(row) => row.objectId} />
    <h2 className="text-base font-semibold text-[#102034]">برندها</h2><DataTable columns={brandColumns} rows={brands} rowKey={(row) => row.objectId} />
    <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>پیش‌نمایش چیدمان</CardTitle><div className="flex gap-2"><Button type="button" variant="outline" onClick={() => setPreview(!preview)}>{preview ? "بستن پیش‌نمایش" : "نمایش پیش‌نمایش"}</Button>{preview && <Button type="button" variant="outline" onClick={() => setMobile(!mobile)}>{mobile ? "نمای دسکتاپ" : "نمای موبایل"}</Button>}</div></div></CardHeader>{preview && <CardContent><div className={`mx-auto space-y-3 ${mobile ? "max-w-xs" : "max-w-4xl"}`}>
      {[...config.sections].filter((section) => section.visible).sort((a, b) => a.order - b.order).map((section) => <Card key={section.id} className="p-5 text-sm"><h3 className="font-semibold text-[#102034]">{labels[section.id]}</h3>{section.id === "hero" && config.heroes.filter((item) => item.active).sort((a, b) => a.order - b.order).slice(0, 1).map((item, index) => <Preview key={index} src={mobile ? item.mobileImage : item.desktopImage} />)}{section.id === "promotions" && config.promotions.filter((item) => item.active).sort((a, b) => a.order - b.order).map((item, index) => <Preview key={index} src={item.image} />)}{section.id === "categories" && <p className="mt-2 text-[#6B7280]">{categories.filter((item) => config.categories.find((entry) => entry.id === item.objectId)?.visible !== false).map((item) => item.title).join("، ")}</p>}{section.id === "brands" && <p className="mt-2 text-[#6B7280]">{brands.filter((item) => config.brands.find((entry) => entry.id === item.objectId)?.visible !== false).map((item) => item.title).join("، ")}</p>}{(section.id === "products" || section.id === "magazine") && <p className="mt-2 text-[#6B7280]">محتوا به صورت خودکار بارگذاری می‌شود.</p>}</Card>)}
    </div></CardContent>}</Card>
  </div></DashboardLayout>;
}
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="grid gap-2 text-sm font-medium text-[#334155]"><span>{label}</span>{children}</label>; }
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) { return <input aria-label={label} type="checkbox" className="size-4 accent-[#1F3A5F]" checked={checked} onChange={(e) => onChange(e.target.checked)} />; }
function Order({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) { return <Input aria-label={label} type="number" min="0" className="w-24" value={value} onChange={(e) => onChange(Number(e.target.value))} />; }
function OrderActive({ value, onChange }: { value: { order: number; active: boolean }; onChange: (value: { order: number; active: boolean }) => void }) { return <div className="flex flex-wrap items-end gap-5"><Field label="ترتیب نمایش"><Order label="ترتیب نمایش" value={value.order} onChange={(order) => onChange({ ...value, order })} /></Field><label className="flex h-11 items-center gap-3 text-sm font-medium text-[#334155]"><Check label="فعال" checked={value.active} onChange={(active) => onChange({ ...value, active })} />فعال</label></div>; }
function Preview({ src }: { src: string }) { return src ? <div className="text-xs text-[#6B7280]"><span>پیش‌نمایش تصویر</span><img src={src} alt="پیش‌نمایش بنر" className="mt-2 max-h-32 max-w-full object-contain" /></div> : null; }
