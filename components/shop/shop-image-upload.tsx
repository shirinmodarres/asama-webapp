"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { getErrorMessage } from "@/lib/api/api-error";
import { httpClient, resolveApiUrl } from "@/lib/api/http-client";

type Props = { label: string; value: string; onChange: (value: string) => void; mediaType: "brands" | "categories" | "hero" | "promotions" | "magazine" | "assets"; slug?: string; allowSvg?: boolean; svgOnly?: boolean; onUploadingChange?: (uploading: boolean) => void };
export function ShopImageUpload({ label, value, onChange, mediaType, slug = "", allowSvg = false, svgOnly = false, onUploadingChange }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const types = svgOnly ? ["image/svg+xml"] : ["image/jpeg", "image/png", "image/webp", ...(allowSvg ? ["image/svg+xml"] : [])];
  const needsSlug = ["brands", "categories", "magazine"].includes(mediaType);
  const upload = async (file?: File) => {
    if (!file) return;
    if ((allowSvg || svgOnly) && /\.svg$/i.test(file.name) && file.type !== "image/svg+xml") file = new File([file], file.name, { type: "image/svg+xml" });
    setError("");
    if (needsSlug && !slug) { setError("ابتدا اسلاگ را وارد کنید."); if (input.current) input.current.value = ""; return; }
    if (!types.includes(file.type) || !file.size) { setError("نوع فایل یا محتوای آن معتبر نیست."); if (input.current) input.current.value = ""; return; }
    if (file.size > (file.type === "image/svg+xml" ? 256 * 1024 : 8 * 1024 * 1024)) { setError(file.type === "image/svg+xml" ? "حجم SVG باید کمتر از ۲۵۶ کیلوبایت باشد." : "حجم تصویر باید کمتر از ۸ مگابایت باشد."); if (input.current) input.current.value = ""; return; }
    setUploading(true); onUploadingChange?.(true);
    try { const params = new URLSearchParams({ type: mediaType }); if (needsSlug) params.set("slug", slug); const result = await httpClient.upload<{ url: string }>(`/api/admin/shop/media?${params}`, file); onChange(result.url); }
    catch (cause) { setError(getErrorMessage(cause)); }
    finally { setUploading(false); onUploadingChange?.(false); if (input.current) input.current.value = ""; }
  };
  return <div className="space-y-3" aria-busy={uploading}>
    <span id={id} className="block text-sm font-medium text-[#334155]">{label}</span>
    {value && <div className="flex min-h-28 items-center justify-center rounded-[14px] border border-[#D7DEE6] bg-white p-3"><img src={resolveApiUrl(value)} alt={`پیش‌نمایش ${label}`} className="max-h-40 max-w-full object-contain" /></div>}
    <input ref={input} type="file" accept={[...types, ...(allowSvg || svgOnly ? [".svg"] : [])].join(",")} aria-labelledby={id} className="sr-only" disabled={uploading} onChange={(event) => void upload(event.target.files?.[0])} />
    <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={uploading} onClick={() => input.current?.click()}>{uploading ? "در حال بارگذاری..." : value ? "جایگزینی تصویر" : "بارگذاری تصویر"}</Button>{value && <Button type="button" variant="ghost" disabled={uploading} onClick={() => { setError(""); onChange(""); }}>حذف تصویر</Button>}</div>
    {needsSlug && !slug && <p className="text-xs text-[#6B7280]">ابتدا عنوان یا اسلاگ را وارد کنید.</p>}
    <p className="text-xs leading-6 text-[#6B7280]">{svgOnly ? "SVG، حداکثر ۲۵۶ کیلوبایت" : `PNG، JPEG، WebP${allowSvg ? " یا SVG" : ""}؛ حداکثر ۸ مگابایت${allowSvg ? " (SVG: ۲۵۶ کیلوبایت)" : ""}`}</p>
    {error && <InlineErrorMessage message={error} />}
  </div>;
}
