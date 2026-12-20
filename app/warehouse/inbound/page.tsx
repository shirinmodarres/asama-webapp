"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  Plus,
  PackageSearch,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { InlineErrorMessage } from "@/components/shared/inline-error-message";
import { LoadingState } from "@/components/shared/loading-state";
import { PageErrorMessage } from "@/components/shared/page-error-message";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, getErrorMessage } from "@/lib/api/api-error";
import { isProductIdentifierRequired } from "@/lib/domain/product-identifier";
import { formatDateTime, formatNumber } from "@/lib/expert/utils";
import type { Product } from "@/lib/models/product.model";
import type { SepidarStock } from "@/lib/models/stock.model";
import { getStoredCurrentUser } from "@/lib/services/auth.service";
import { listProducts } from "@/lib/services/product.service";
import { listStocks } from "@/lib/services/stock.service";
import {
  createInboundReceipt,
  validateInboundReceipt,
  getInboundImport,
  retryInboundImport,
  startInboundImport,
  type InboundImportJob,
} from "@/lib/services/warehouse.service";
import { formatFaDigits, normalizeDigits } from "@/lib/utils/number-format";
import { splitInboundReceiptGroups } from "./receipt-batches";
import {
  extractDuplicateDetails,
  extractValidationFieldErrors,
  isEmptyImportRow,
  parseInboundImportFile,
  type ValidationFieldError,
} from "./import-helpers";

interface ReceiptUnitDraft {
  rowId: string;
  productIdentifier: string;
  serialNumber: string;
  trackingCode: string;
}

interface ReceiptGroupDraft {
  rowId: string;
  productObjectId: string;
  units: ReceiptUnitDraft[];
}

interface InboundReceiptDraftState {
  groups: ReceiptGroupDraft[];
  selectedStockId: string;
  notes: string;
  supplierName: string;
  savedAt: string;
}

interface MultiImportPreview {
  groups: ReceiptGroupDraft[];
  totalRows: number;
  invalidRows: Array<{ rowNumber: number; reason: string }>;
}

function hasImportedRows(groups: ReceiptGroupDraft[]) {
  return groups.some((group) => group.units.some((unit) => unit.rowId.startsWith("excel-")));
}

function inboundImportStorageKey() {
  const user = getStoredCurrentUser();
  return user ? `asama.inbound.import.${user.objectId}` : null;
}

type InboundFieldErrorState = Record<
  string,
  Partial<
    Record<
      "productIdentifier" | "serialNumber" | "trackingCode" | "productObjectId",
      string
    >
  >
>;

export default function WarehouseInboundPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stocks, setStocks] = useState<SepidarStock[]>([]);
  const [groups, setGroups] = useState<ReceiptGroupDraft[]>([]);
  const [selectedStockId, setSelectedStockId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [importJob, setImportJob] = useState<InboundImportJob | null>(null);
  const [importJobId, setImportJobId] = useState<string | null>(null);
  const [importJobError, setImportJobError] = useState("");
  const importRunning = importJobId !== null && importJob?.status !== "completed";
  const [isImporting, setIsImporting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [groupErrors, setGroupErrors] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<InboundFieldErrorState>({});
  const [notes, setNotes] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [multiImportPreview, setMultiImportPreview] =
    useState<MultiImportPreview | null>(null);
  const [isMultiImporting, setIsMultiImporting] = useState(false);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const multiImportInput = useRef<HTMLInputElement | null>(null);
  const draftReadyRef = useRef(false);
  const skipNextDraftSaveRef = useRef(false);

  useEffect(() => {
    let isMounted = true;
    async function load() {
      setIsLoading(true);
      setError("");
      try {
        const [productData, stockData] = await Promise.all([
          listProducts("warehouse"),
          listStocks(),
        ]);
        if (!isMounted) return;
        const allowedProducts = productData.filter(
          (product) => product.isSyncedFromSepidar,
        );
        const activeStocks = stockData.filter((stock) => stock.isActive);
        setProducts(allowedProducts);
        setStocks(activeStocks);
        const draft = readInboundReceiptDraft(allowedProducts, activeStocks);
        if (draft) {
          setSelectedStockId(draft.selectedStockId);
          setGroups(draft.groups);
          setNotes(draft.notes);
          setSupplierName(draft.supplierName);
          setDraftMessage(
            `پیش‌نویس ثبت موقت بازیابی شد (${formatDateTime(draft.savedAt)})`,
          );
        } else if (allowedProducts[0]) {
          setSelectedStockId(
            activeStocks.find((stock) => stock.isZagros)?.objectId ||
              activeStocks[0]?.objectId ||
              "",
          );
          setGroups([
            createEmptyGroup(
              allowedProducts[0].objectId,
              getProductIdentifier(allowedProducts[0]),
            ),
          ]);
        }
        draftReadyRef.current = true;
      } catch (loadError) {
        if (isMounted) setError(getErrorMessage(loadError));
      } finally {
        if (isMounted) {
          const key = inboundImportStorageKey();
          if (key) setImportJobId(window.localStorage.getItem(key));
          setIsLoading(false);
        }
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!draftReadyRef.current) return;
    if (skipNextDraftSaveRef.current) {
      skipNextDraftSaveRef.current = false;
      return;
    }
    writeInboundReceiptDraft({ groups, selectedStockId, notes, supplierName });
  }, [groups, notes, selectedStockId, supplierName]);

  useEffect(() => {
    if (!importJobId || !importRunning) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh(jobId: string) {
      try {
        const job = await getInboundImport(jobId);
        if (!active) return;
        setImportJob(job);
        setImportJobError("");
        if (job.status === "completed") return;
      } catch (loadError) {
        if (!active) return;
        setImportJobError(getErrorMessage(loadError));
        if (loadError instanceof ApiError && loadError.code === "INBOUND_IMPORT_NOT_FOUND") {
          const key = inboundImportStorageKey();
          if (key) window.localStorage.removeItem(key);
          setImportJobId(null);
          setError(getErrorMessage(loadError));
          return;
        }
      }
      timer = setTimeout(() => void refresh(jobId), 1500);
    }
    void refresh(importJobId);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [importJobId, importRunning]);

  const productOptions = useMemo(
    () =>
      products.map((product) => {
        return {
          value: product.objectId,
          label: `${formatFaDigits(product.sku || product.sepidarCode || "")} - ${formatFaDigits(product.name)}`,
          description: "",
          searchText: [
            product.name,
            product.sku,
            product.sepidarCode,
            product.brandName,
            product.brand,
            getProductIdentifier(product),
          ]
            .filter(Boolean)
            .join(" "),
        };
      }),
    [products],
  );

  const productIdentifierOptions = useMemo(
    () =>
      Array.from(new Set(products.map(getProductIdentifier).filter(Boolean))),
    [products],
  );

  const stockOptions = useMemo(
    () =>
      stocks.map((stock) => ({
        value: stock.objectId,
        label: `${stock.code ? `${formatFaDigits(stock.code)} - ` : ""}${stock.title}`,
        description: stock.isZagros ? "انبار زاگرس" : "",
        searchText: [stock.code, stock.title].filter(Boolean).join(" "),
      })),
    [stocks],
  );

  const totalUnits = groups.reduce((sum, group) => sum + group.units.length, 0);

  const addGroup = () => {
    const defaultProductId = products[0]?.objectId || "";
    setGroups((current) => [
      ...current,
      createEmptyGroup(defaultProductId, getProductIdentifier(products[0])),
    ]);
  };

  const removeGroup = (rowId: string) => {
    setGroups((current) => {
      const next = current.filter((group) => group.rowId !== rowId);
      return next.length
        ? next
        : [
            createEmptyGroup(
              products[0]?.objectId || "",
              getProductIdentifier(products[0]),
            ),
          ];
    });
    setGroupErrors((current) => {
      const next = { ...current };
      delete next[rowId];
      return next;
    });
  };

  const updateGroupProduct = (rowId: string, productObjectId: string) => {
    const productIdentifier = getProductIdentifier(
      products.find((product) => product.objectId === productObjectId),
    );
    setGroups((current) =>
      current.map((group) =>
        group.rowId === rowId
          ? {
              ...group,
              productObjectId,
              units: group.units.map((unit) => ({
                ...unit,
                productIdentifier,
              })),
            }
          : group,
      ),
    );
  };

  const updateProductIdentifier = (
    rowId: string,
    unitId: string,
    value: string,
  ) => {
    const normalizedIdentifier = normalizeDigits(value.trim());
    const matchedProduct = products.find(
      (product) =>
        normalizeDigits(getProductIdentifier(product)) === normalizedIdentifier,
    );
    setGroups((current) =>
      current.map((group) => {
        if (group.rowId !== rowId) return group;
        if (!matchedProduct) {
          return {
            ...group,
            units: group.units.map((unit) =>
              unit.rowId === unitId
                ? { ...unit, productIdentifier: value }
                : unit,
            ),
          };
        }
        const productIdentifier = getProductIdentifier(matchedProduct);
        return {
          ...group,
          productObjectId: matchedProduct.objectId,
          units: group.units.map((unit) => ({ ...unit, productIdentifier })),
        };
      }),
    );
  };

  const updateGroupQuantity = (rowId: string, quantity: number) => {
    setGroups((current) =>
      current.map((group) => {
        if (group.rowId !== rowId) return group;
        const nextUnits = [...group.units];
        if (quantity > nextUnits.length) {
          const productIdentifier = getProductIdentifier(
            products.find(
              (product) => product.objectId === group.productObjectId,
            ),
          );
          while (nextUnits.length < quantity) {
            nextUnits.push(createEmptyUnit(productIdentifier));
          }
        } else if (quantity < nextUnits.length) {
          nextUnits.length = Math.max(0, quantity);
        }
        return { ...group, units: nextUnits };
      }),
    );
  };

  const updateUnit = (
    rowId: string,
    unitId: string,
    patch: Partial<
      Pick<
        ReceiptUnitDraft,
        "productIdentifier" | "serialNumber" | "trackingCode"
      >
    >,
  ) => {
    setGroups((current) =>
      current.map((group) =>
        group.rowId !== rowId
          ? group
          : {
              ...group,
              units: group.units.map((unit) =>
                unit.rowId === unitId ? { ...unit, ...patch } : unit,
              ),
            },
      ),
    );
  };

  const importUnitsForGroup = async (rowId: string, file: File) => {
    setIsImporting(rowId);
    setError("");
    try {
      const importedRows = await parseInboundImportFile(file);
      const normalized = importedRows
        .filter((row) => !isEmptyImportRow(row))
        .map((row, index) => ({
          rowId: `excel-${row.excelRowNumber}-${rowId}-${index}`,
          productIdentifier: normalizeDigits(row.productIdentifier.trim()),
          serialNumber: normalizeDigits(row.serialNumber.trim()),
          trackingCode: normalizeDigits(row.trackingCode.trim()),
        }));
      setGroups((current) =>
        current.map((group) =>
          group.rowId === rowId ? { ...group, units: normalized } : group,
        ),
      );
      setMessage(
        `${formatNumber(normalized.length)} ردیف برای این کالا از فایل اضافه شد.`,
      );
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsImporting(null);
    }
  };

  const previewMultiProductImport = async (file: File) => {
    if (!selectedStockId) {
      setError("ابتدا انبار مقصد را انتخاب کنید.");
      return;
    }
    setIsMultiImporting(true);
    setError("");
    try {
      const rows = (await parseInboundImportFile(file)).filter(
        (row) => !isEmptyImportRow(row),
      );
      const productsByIdentifier = new Map<string, Product[]>();
      products
        .filter((product) => product.status === "active")
        .forEach((product) => {
          const identifier = normalizeDigits(getProductIdentifier(product));
          if (identifier)
            productsByIdentifier.set(identifier, [
              ...(productsByIdentifier.get(identifier) || []),
              product,
            ]);
        });
      const invalidRows: Array<{ rowNumber: number; reason: string }> = [];
      if (!rows.length) {
        invalidRows.push({
          rowNumber: 0,
          reason: "فایل هیچ ردیف کالایی ندارد.",
        });
      }
      const serialRows = new Map<string, number[]>();
      const trackingRows = new Map<string, number[]>();
      const resolved = rows.map((row) => {
        const productIdentifier = normalizeDigits(row.productIdentifier.trim());
        const serialNumber = normalizeDigits(row.serialNumber.trim());
        const trackingCode = normalizeDigits(row.trackingCode.trim());
        const matches = productsByIdentifier.get(productIdentifier) || [];
        const product = matches.length === 1 ? matches[0] : undefined;
        if (!productIdentifier) {
          invalidRows.push({
            rowNumber: row.excelRowNumber,
            reason: "شناسه محصول الزامی است.",
          });
        } else if (matches.length !== 1) {
          invalidRows.push({
            rowNumber: row.excelRowNumber,
            reason: matches.length
              ? "شناسه به چند کالا تعلق دارد؛ کالا را دستی انتخاب کنید."
              : "شناسه محصول معتبر نیست یا کالا فعال نیست.",
          });
        }
        if (!serialNumber && !trackingCode) {
          invalidRows.push({
            rowNumber: row.excelRowNumber,
            reason: "حداقل سریال یا کد رهگیری الزامی است.",
          });
        }
        const serialKey = serialNumber.toLowerCase();
        const trackingKey = trackingCode.toLowerCase();
        if (serialKey)
          serialRows.set(serialKey, [
            ...(serialRows.get(serialKey) || []),
            row.excelRowNumber,
          ]);
        if (trackingKey)
          trackingRows.set(trackingKey, [
            ...(trackingRows.get(trackingKey) || []),
            row.excelRowNumber,
          ]);
        return { row, product, productIdentifier, serialNumber, trackingCode };
      });
      [serialRows, trackingRows].forEach((duplicates, index) => {
        duplicates.forEach((rowNumbers) => {
          if (rowNumbers.length > 1) {
            rowNumbers.forEach((rowNumber) =>
              invalidRows.push({
                rowNumber,
                reason:
                  index === 0
                    ? "سریال در فایل تکراری است."
                    : "کد رهگیری در فایل تکراری است.",
              }),
            );
          }
        });
      });
      const groupsByProduct = new Map<string, ReceiptGroupDraft>();
      resolved.forEach((entry, index) => {
        if (
          !entry.product ||
          invalidRows.some(
            (invalid) => invalid.rowNumber === entry.row.excelRowNumber,
          )
        )
          return;
        const current = groupsByProduct.get(entry.product.objectId) || {
          rowId: `excel-${entry.product.objectId}`,
          productObjectId: entry.product.objectId,
          units: [],
        };
        current.units.push({
          rowId: `excel-${entry.row.excelRowNumber}-${Date.now()}-${index}`,
          productIdentifier: entry.productIdentifier,
          serialNumber: entry.serialNumber,
          trackingCode: entry.trackingCode,
        });
        groupsByProduct.set(entry.product.objectId, current);
      });
      const importedGroups = [...groupsByProduct.values()];
      setMultiImportPreview({
        groups: importedGroups,
        totalRows: rows.length,
        invalidRows,
      });
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsMultiImporting(false);
    }
  };

  const validateGroup = (group: ReceiptGroupDraft) => {
    const errors: string[] = [];
    const product = products.find(
      (item) => item.objectId === group.productObjectId,
    );
    const identifierRequired = isProductIdentifierRequired(product);
    if (!group.productObjectId) errors.push("کالا انتخاب نشده است.");
    if (group.units.length === 0)
      errors.push("حداقل یک ردیف برای این کالا ثبت کنید.");

    group.units.forEach((unit) => {
      const identifier = normalizeDigits(unit.productIdentifier.trim());
      const track = normalizeDigits(unit.trackingCode.trim());
      if (identifierRequired && !identifier) {
        errors.push("شناسه کالا برای یکی از ردیف‌ها خالی است.");
      }
      if (!track && !normalizeDigits(unit.serialNumber.trim()))
        errors.push("سریال یا کد رهگیری برای یکی از ردیف‌ها الزامی است.");
    });
    return errors;
  };

  const canSubmit =
    groups.length > 0 &&
    (hasImportedRows(groups) || groups.every((group) => validateGroup(group).length === 0));

  const submitReceipt = async (receiptGroups: ReceiptGroupDraft[] = groups) => {
    setError("");
    setMessage("");
    setGroupErrors({});
    setFieldErrors({});

    if (!selectedStockId) {
      setError("لطفاً انبار مقصد را انتخاب کنید.");
      return;
    }
    if (!receiptGroups.length) {
      setError("حداقل یک کالا برای ثبت ورود اضافه کنید.");
      return;
    }

    if (hasImportedRows(receiptGroups)) {
      if (importRunning) return;
      setIsSubmitting(true);
      try {
        const rows = receiptGroups.flatMap((group) => group.units.map((unit) => ({
          productObjectId: group.productObjectId,
          productIdentifier: unit.productIdentifier,
          serialNumber: unit.serialNumber,
          trackingCode: unit.trackingCode,
          rowNumber: Number(unit.rowId.match(/^excel-(\d+)-/)?.[1]) || 0,
        })));
        const job = await startInboundImport({
          stockObjectId: selectedStockId,
          rows,
          notes: notes.trim(),
          supplierName: supplierName.trim(),
        });
        setImportJobId(job.id);
        setImportJob(job);
        setImportJobError("");
        const key = inboundImportStorageKey();
        if (key) window.localStorage.setItem(key, job.id);
        window.localStorage.removeItem(INBOUND_RECEIPT_DRAFT_KEY);
        skipNextDraftSaveRef.current = true;
        setGroups([]);
        setDraftMessage("");
        setNotes("");
        setSupplierName("");
      } catch (submitError) {
        setError(getErrorMessage(submitError));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const nextGroupErrors: Record<string, string> = {};
    receiptGroups.forEach((group) => {
      const errors = validateGroup(group);
      if (errors.length) nextGroupErrors[group.rowId] = errors[0];
    });
    setGroupErrors(nextGroupErrors);
    if (Object.keys(nextGroupErrors).length > 0) {
      setError("ردیف‌های دارای خطا را اصلاح کنید.");
      focusFirstInboundFieldError(receiptGroups, {});
      return;
    }

    setIsSubmitting(true);
    const batches = splitInboundReceiptGroups(receiptGroups);
    let currentBatch = receiptGroups;
    const completedCodes: string[] = [];
    let remainingGroups = receiptGroups;
    const itemsFor = (batch: ReceiptGroupDraft[]) => batch.map((group) => ({
      productObjectId: group.productObjectId,
      units: group.units.map((unit) => ({
        productObjectId: group.productObjectId,
        productIdentifier: normalizeDigits(unit.productIdentifier.trim()),
        serialNumber: normalizeDigits(unit.serialNumber.trim()),
        trackingCode: normalizeDigits(unit.trackingCode.trim()),
      })),
    }));
    try {
      if (batches.length > 1) {
        await validateInboundReceipt({ stockObjectId: selectedStockId, items: itemsFor(receiptGroups) });
      }
      for (const batch of batches) {
        currentBatch = batch;
        const receipt = await createInboundReceipt({
          stockObjectId: selectedStockId,
          items: itemsFor(batch),
          notes: notes.trim() || undefined,
          supplierName: supplierName.trim() || undefined,
          createdByName: getStoredCurrentUser()?.fullName ?? undefined,
        });
        completedCodes.push(receipt.receiptCode);
        const savedIds = new Set(batch.flatMap((group) => group.units.map((unit) => unit.rowId)));
        remainingGroups = remainingGroups.map((group) => ({ ...group, units: group.units.filter((unit) => !savedIds.has(unit.rowId)) })).filter((group) => group.units.length > 0);
        if (remainingGroups.length) {
          writeInboundReceiptDraft({ groups: remainingGroups, selectedStockId, notes, supplierName });
          setGroups(remainingGroups);
        }
      }
      setMessage(`رسیدهای ورود ثبت شدند: ${completedCodes.map(formatFaDigits).join("، ")}`);
      window.localStorage.removeItem(INBOUND_RECEIPT_DRAFT_KEY);
      setDraftMessage("");
      skipNextDraftSaveRef.current = true;
      setGroups(
        receiptGroups.map((group) =>
          createEmptyGroup(
            group.productObjectId,
            getProductIdentifier(
              products.find(
                (product) => product.objectId === group.productObjectId,
              ),
            ),
          ),
        ),
      );
      setNotes("");
      setSupplierName("");
    } catch (submitError) {
      const validationErrors = extractInboundValidationFieldErrors(submitError);
      if (validationErrors.length) {
        const nextFieldErrors = buildInboundFieldErrors(
          validationErrors,
          currentBatch,
        );
        setFieldErrors(nextFieldErrors);
        setGroupErrors(
          buildInboundGroupErrors(validationErrors, currentBatch),
        );
        setError(completedCodes.length ? `رسیدهای ثبت‌شده: ${completedCodes.map(formatFaDigits).join("، ")}. سایر ردیف‌ها ثبت نشده‌اند.` : "");
        focusFirstInboundFieldError(currentBatch, nextFieldErrors);
        return;
      }
      const completed = completedCodes.length ? `رسیدهای ثبت‌شده: ${completedCodes.map(formatFaDigits).join("، ")}. ` : "";
      setError(`${completed}ثبت متوقف شد. پیش از تلاش مجدد، وضعیت آخرین درخواست را در فهرست رسیدها بررسی کنید. ${formatInboundSubmitError(submitError)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const retryImport = async () => {
    if (!importJob || isSubmitting) return;
    setIsSubmitting(true);
    setImportJobError("");
    try {
      setImportJob(await retryInboundImport(importJob.id));
    } catch (retryError) {
      setImportJobError(getErrorMessage(retryError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveDraft = () => {
    const savedAt = writeInboundReceiptDraft({
      groups,
      selectedStockId,
      notes,
      supplierName,
    });
    setDraftMessage(`پیش‌نویس ثبت موقت ذخیره شد (${formatDateTime(savedAt)})`);
  };

  const clearDraft = () => {
    window.localStorage.removeItem(INBOUND_RECEIPT_DRAFT_KEY);
    setDraftMessage("پیش‌نویس ثبت موقت پاک شد.");
  };

  return (
    <DashboardLayout role="warehouse" title="ورود کالا">
      {isLoading ? (
        <LoadingState title="در حال دریافت کالاها" />
      ) : error && products.length === 0 ? (
        <PageErrorMessage title="دریافت کالاها انجام نشد" message={error} />
      ) : (
        <div className="space-y-5">
          {message ? (
            <div className="asama-banner px-4 py-3 text-sm">{message}</div>
          ) : null}
          {draftMessage ? (
            <div className="asama-banner px-4 py-3 text-sm">{draftMessage}</div>
          ) : null}
          {error ? <InlineErrorMessage message={error} /> : null}

          <Card className="p-5">
            <div className="mb-4 rounded-xl border border-[#DDEAE0] bg-[#F3FAF4] p-3 text-sm font-medium text-[#2F6B3A]">
              هر رسید می‌تواند چند کالا داشته باشد. برای هر واحد، سریال یا کد
              رهگیری ثبت کنید.
            </div>

            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(220px,280px)_180px]">
              <label className="grid gap-2 text-sm font-medium text-[#334155]">
                <span>انبار مقصد</span>
                <SearchableSelect
                  value={selectedStockId || undefined}
                  onValueChange={(value) => setSelectedStockId(value)}
                  options={stockOptions}
                  placeholder="انتخاب انبار"
                  searchPlaceholder="جستجو در انبارها"
                  emptyMessage="انباری پیدا نشد"
                  normalizeSearch
                />
              </label>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#FBFCFD] p-3 text-sm">
                <p className="text-[#6B7280]">تعداد کالاهای ثبت‌شده</p>
                <p className="mt-1 text-lg font-semibold text-[#102034]">
                  {formatNumber(groups.length)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#FBFCFD] p-3 text-sm">
                <p className="text-[#6B7280]">تعداد واحدها</p>
                <p className="mt-1 text-lg font-semibold text-[#102034]">
                  {formatNumber(totalUnits)}
                </p>
              </div>
            </div>
            {importJobId ? (
              <div className="mt-4 space-y-3 rounded-xl border border-[#D7E4EF] bg-[#F8FBFD] p-4" aria-live="polite">
                <h2 className="font-semibold text-[#102034]">پیشرفت ورود گروهی</h2>
                {importJob ? (
                  <>
                    <p className="text-sm text-[#475569]">
                      {importJob.status === "queued" ? "در صف پردازش" :
                        importJob.status === "running" ? "در حال پردازش" : "پردازش پایان یافت"}
                    </p>
                    <progress className="w-full" aria-label="پیشرفت ورود گروهی" value={importJob.processed} max={importJob.total} />
                    <p className="text-sm text-[#334155]">
                      {formatNumber(importJob.processed)} از {formatNumber(importJob.total)} ردیف پردازش شد
                      {" · "}{formatNumber(importJob.succeeded)} موفق
                      {" · "}{formatNumber(importJob.failed)} ناموفق
                    </p>
                    {importJob.receipts.length ? (
                      <details className="text-sm">
                        <summary className="cursor-pointer">رسیدهای ثبت‌شده ({formatNumber(importJob.receipts.length)})</summary>
                        <ul className="mt-2 flex flex-wrap gap-3">
                          {importJob.receipts.map((receipt) => (
                            <li key={receipt.id}>
                              <Link className="underline" href={`/warehouse/inbound/receipts/${receipt.id}`}>
                                {formatFaDigits(receipt.code)}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                    {importJob.issues.length ? (
                      <details className="text-sm">
                        <summary className="cursor-pointer">خطاهای ردیف‌ها</summary>
                        <ul className="mt-2 max-h-40 overflow-auto">
                          {importJob.issues.map((issue, index) => (
                            <li key={index}>ردیف {formatNumber(issue.rowNumber)}: {issue.reason}</li>
                          ))}
                        </ul>
                        <Button type="button" variant="outline" className="mt-2" onClick={() => downloadMultiImportReport(importJob.issues)}>
                          دانلود گزارش خطا
                        </Button>
                      </details>
                    ) : null}
                    {importJob.status === "completed" && importJob.retryable > 0 ? (
                      <Button type="button" disabled={isSubmitting} onClick={() => void retryImport()}>
                        تلاش مجدد برای {formatNumber(importJob.retryable)} ردیف
                      </Button>
                    ) : null}
                  </>
                ) : <p className="text-sm">در حال دریافت وضعیت ورود گروهی…</p>}
                {importJobError ? <InlineErrorMessage message={importJobError} /> : null}
              </div>
            ) : null}
            <div className="mt-4 space-y-3 rounded-xl border border-[#D7E4EF] bg-[#F8FBFD] p-4">
              <div>
                <h2 className="font-semibold text-[#102034]">
                  ورود چند کالا از فایل
                </h2>
                <p className="mt-1 text-sm leading-6 text-[#64748B]">
                  ابتدا انبار را انتخاب کنید. هر ردیف یک واحد است و ستون‌های A،
                  B و C به‌ترتیب شناسه محصول سپیدار، سریال و کد رهگیری هستند.
                  حداقل سریال یا کد رهگیری را وارد کنید.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={multiImportInput}
                  type="file"
                  accept=".xlsx,.csv,.tsv,text/csv,text/tab-separated-values"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) await previewMultiProductImport(file);
                  }}
                />
                <Button
                  type="button"
                  onClick={() => multiImportInput.current?.click()}
                  disabled={
                    isMultiImporting || isSubmitting || !selectedStockId
                  }
                >
                  <FileSpreadsheet className="size-4" />
                  {isMultiImporting
                    ? "در حال بررسی فایل..."
                    : "افزودن گروهی کالاها از اکسل"}{" "}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={downloadInboundImportTemplate}
                >
                  دریافت فایل نمونه
                </Button>
                <span className="text-xs text-[#6B7280]">
                  فرمت‌های xlsx، csv و tsv
                </span>
              </div>
              {!selectedStockId && (
                <p className="text-xs text-[#9A3412]">
                  برای انتخاب فایل، ابتدا انبار مقصد را انتخاب کنید.
                </p>
              )}
            </div>
          </Card>

          <div className="space-y-4">
            {groups.map((group, groupIndex) => {
              const product = products.find(
                (item) => item.objectId === group.productObjectId,
              );
              const progress = countCompletedUnits(
                group.units,
                isProductIdentifierRequired(product),
              );
              return (
                <Card key={group.rowId} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#102034]">
                        کالای {formatNumber(groupIndex + 1)}
                      </h3>
                      <p className="mt-1 text-sm text-[#64748B]">
                        {progress} از {group.units.length} مورد تکمیل شده
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="حذف کالا"
                        onClick={() => removeGroup(group.rowId)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm font-medium text-[#334155] md:col-span-2">
                      <span>کالا</span>
                      <div className="relative">
                        <PackageSearch className="pointer-events-none absolute top-1/2 right-3.5 z-10 size-4 -translate-y-1/2 text-[#6CAE75]" />
                        <SearchableSelect
                          value={group.productObjectId || undefined}
                          onValueChange={(value) =>
                            updateGroupProduct(group.rowId, value)
                          }
                          options={productOptions}
                          placeholder="انتخاب کالا"
                          searchPlaceholder="جستجو در کالاها"
                          emptyMessage="کالایی پیدا نشد"
                          triggerClassName="pr-10"
                          normalizeSearch
                        />
                      </div>
                      {groupErrors[group.rowId] ? (
                        <p className="text-xs leading-6 text-[#B45309]">
                          {groupErrors[group.rowId]}
                        </p>
                      ) : null}
                    </label>
                    <label className="grid gap-2 text-sm font-medium text-[#334155]">
                      <span>تعداد</span>
                      <Input
                        inputMode="numeric"
                        value={group.units.length}
                        onChange={(event) => {
                          const quantity = Math.max(
                            0,
                            Number(normalizeDigits(event.target.value)) || 0,
                          );
                          updateGroupQuantity(group.rowId, quantity);
                        }}
                      />
                    </label>
                    <label className="grid gap-2 text-sm font-medium text-[#334155]">
                      <span>بارگذاری از فایل</span>
                      <div className="flex gap-2">
                        <input
                          ref={(element) => {
                            fileInputs.current[group.rowId] = element;
                          }}
                          type="file"
                          accept=".xlsx,.csv,.tsv,text/csv,text/tab-separated-values"
                          className="hidden"
                          onChange={async (event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file)
                              await importUnitsForGroup(group.rowId, file);
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            fileInputs.current[group.rowId]?.click()
                          }
                          disabled={
                            !group.productObjectId ||
                            isImporting === group.rowId
                          }
                        >
                          <Upload className="size-4" />
                          {isImporting === group.rowId
                            ? "در حال ایمپورت..."
                            : "ایمپورت فایل"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            updateGroupQuantity(
                              group.rowId,
                              group.units.length + 1,
                            )
                          }
                          disabled={!group.productObjectId}
                        >
                          <Plus className="size-4" />
                          افزودن ردیف
                        </Button>
                      </div>
                    </label>
                  </div>

                  {product ? (
                    <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                      <InfoItem label="نام کالا" value={product.name} />
                      <InfoItem
                        label="کد کالا"
                        value={formatFaDigits(
                          product.sku || product.sepidarCode || "-",
                        )}
                      />
                      <InfoItem
                        label="برند"
                        value={product.brandName || product.brand || "-"}
                      />
                    </dl>
                  ) : null}

                  <div className="mt-5 overflow-x-auto rounded-xl border border-[#E5E7EB]">
                    <datalist id={`product-identifiers-${group.rowId}`}>
                      {productIdentifierOptions.map((identifier) => (
                        <option key={identifier} value={identifier} />
                      ))}
                    </datalist>
                    <table className="min-w-full border-collapse text-right text-sm">
                      <thead>
                        <tr className="bg-[#F8FBFD] text-[#1F3A5F]">
                          <th className="px-3 py-2 font-semibold">ردیف</th>
                          <th className="px-3 py-2 font-semibold">
                            شناسه محصول
                          </th>
                          <th className="px-3 py-2 font-semibold">سریال</th>
                          <th className="px-3 py-2 font-semibold">کد رهگیری</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.units.map((unit, index) => (
                          <tr
                            key={unit.rowId}
                            className="border-t border-[#E5E7EB]"
                          >
                            <td className="px-3 py-2">
                              {formatNumber(index + 1)}
                            </td>
                            <td className="px-3 py-2">
                              <div
                                data-inbound-field="productIdentifier"
                                data-unit-row-id={unit.rowId}
                              >
                                <Input
                                  value={unit.productIdentifier}
                                  list={`product-identifiers-${group.rowId}`}
                                  onChange={(event) =>
                                    updateProductIdentifier(
                                      group.rowId,
                                      unit.rowId,
                                      event.target.value,
                                    )
                                  }
                                  placeholder="شناسه محصول"
                                  aria-invalid={Boolean(
                                    fieldErrors[unit.rowId]?.productIdentifier,
                                  )}
                                  ref={(element) => {
                                    if (!element) return;
                                    element.dataset.unitRowId = unit.rowId;
                                    element.dataset.inboundField =
                                      "productIdentifier";
                                  }}
                                />
                                <FieldMessage
                                  message={
                                    fieldErrors[unit.rowId]?.productIdentifier
                                  }
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <div
                                data-inbound-field="serialNumber"
                                data-unit-row-id={unit.rowId}
                              >
                                <Input
                                  value={unit.serialNumber}
                                  onChange={(event) =>
                                    updateUnit(group.rowId, unit.rowId, {
                                      serialNumber: event.target.value,
                                    })
                                  }
                                  placeholder="سریال"
                                  aria-invalid={Boolean(
                                    fieldErrors[unit.rowId]?.serialNumber,
                                  )}
                                />
                                <FieldMessage
                                  message={
                                    fieldErrors[unit.rowId]?.serialNumber
                                  }
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-start gap-2">
                                <div
                                  className="flex-1"
                                  data-inbound-field="trackingCode"
                                  data-unit-row-id={unit.rowId}
                                >
                                  <Input
                                    value={unit.trackingCode}
                                    onChange={(event) =>
                                      updateUnit(group.rowId, unit.rowId, {
                                        trackingCode: event.target.value,
                                      })
                                    }
                                    placeholder="کد رهگیری"
                                    aria-invalid={Boolean(
                                      fieldErrors[unit.rowId]?.trackingCode,
                                    )}
                                  />
                                  <FieldMessage
                                    message={
                                      fieldErrors[unit.rowId]?.trackingCode
                                    }
                                  />
                                </div>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  aria-label="حذف ردیف"
                                  onClick={() =>
                                    setGroups((current) =>
                                      current.map((currentGroup) =>
                                        currentGroup.rowId !== group.rowId
                                          ? currentGroup
                                          : {
                                              ...currentGroup,
                                              units: currentGroup.units.filter(
                                                (entry) =>
                                                  entry.rowId !== unit.rowId,
                                              ),
                                            },
                                      ),
                                    )
                                  }
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" onClick={addGroup}>
              <Plus className="size-4" />
              افزودن کالای جدید
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={saveDraft}
              disabled={isSubmitting}
            >
              <Save className="size-4" />
              ثبت موقت
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={clearDraft}
              disabled={isSubmitting}
            >
              پاک کردن پیش‌نویس
            </Button>
            <Button
              type="button"
              onClick={() => void submitReceipt()}
              disabled={isSubmitting || !canSubmit || (importRunning && hasImportedRows(groups))}
            >
              {isSubmitting ? "در حال ثبت..." : "ثبت ورود کالا"}
            </Button>
          </div>

          <Card className="p-5">
            <label className="grid gap-2 text-sm font-medium text-[#334155]">
              <span>نام تامین کننده</span>
              <Input
                value={supplierName}
                onChange={(event) => setSupplierName(event.target.value)}
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-[#334155]">
              <span className="mt-4">توضیحات</span>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
            <p className="mt-3 text-xs text-[#6B7280]">
              آخرین بروزرسانی کالاها: {formatDateTime(new Date().toISOString())}
            </p>
          </Card>
        </div>
      )}
      <AlertDialog
        open={Boolean(multiImportPreview)}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setMultiImportPreview(null);
        }}
      >
        <AlertDialogContent className="max-w-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>پیش‌نمایش ورود چندکالا</AlertDialogTitle>
            <AlertDialogDescription>
              {multiImportPreview?.invalidRows.length
                ? "فایل دارای خطاست و هیچ کالایی ثبت نخواهد شد."
                : "ردیف‌ها پس از تأیید به فرم اضافه می‌شوند. ثبت رسید با دکمه ثبت ورود انجام می‌شود."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-[55vh] space-y-3 overflow-y-auto text-sm">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <InfoItem
                label="تعداد ردیف"
                value={formatNumber(multiImportPreview?.totalRows || 0)}
              />
              <InfoItem
                label="تعداد رسید (حداکثر ۲۰۰ ردیف)"
                value={formatNumber(Math.ceil((multiImportPreview?.totalRows || 0) / 200))}
              />
              <InfoItem
                label="تعداد کالا"
                value={formatNumber(multiImportPreview?.groups.length || 0)}
              />
              <InfoItem
                label="ردیف نامعتبر"
                value={formatNumber(new Set(
                  multiImportPreview?.invalidRows.map((row) => row.rowNumber),
                ).size)}
              />
            </div>
            {multiImportPreview?.groups.map((group) => {
              const product = products.find(
                (item) => item.objectId === group.productObjectId,
              );
              return (
                <div
                  key={group.rowId}
                  className="rounded-lg border border-[#E5E7EB] px-3 py-2"
                >
                  <p className="font-medium text-[#102034]">
                    {product?.name || "کالا"}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    شناسه:{" "}
                    {formatFaDigits(getProductIdentifier(product) || "-")} |
                    تعداد: {formatNumber(group.units.length)}
                  </p>
                </div>
              );
            })}
            {multiImportPreview?.invalidRows.length ? (
              <div className="rounded-lg border border-[#F5D0C5] bg-[#FFF7F5] p-3 text-[#9A3412]">
                {multiImportPreview.invalidRows.map((row, index) => (
                  <p key={`${row.rowNumber}-${index}`}>
                    ردیف {formatNumber(row.rowNumber)}: {row.reason}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>
              انصراف
            </AlertDialogCancel>
            {multiImportPreview?.invalidRows.length ? (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  downloadMultiImportReport(multiImportPreview.invalidRows)
                }
              >
                دانلود گزارش خطا
              </Button>
            ) : null}
            {multiImportPreview?.groups.length ? (
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  if (!multiImportPreview) return;
                  setGroups((current) => {
                    const merged = current.filter((group) =>
                      group.units.some(
                        (unit) =>
                          unit.serialNumber.trim() || unit.trackingCode.trim(),
                      ),
                    );
                    for (const imported of multiImportPreview.groups) {
                      const index = merged.findIndex(
                        (group) =>
                          group.productObjectId === imported.productObjectId,
                      );
                      if (index < 0) {
                        merged.push(imported);
                      } else {
                        merged[index] = {
                          ...merged[index],
                          units: [...merged[index].units, ...imported.units],
                        };
                      }
                    }
                    return merged;
                  });
                  setMultiImportPreview(null);
                  setMessage(
                    `ردیف‌های معتبر فایل به فرم اضافه شدند. ${multiImportPreview.invalidRows.length ? `${formatNumber(new Set(multiImportPreview.invalidRows.map((row) => row.rowNumber)).size)} ردیف نامعتبر کنار گذاشته شد. ` : ""}برای شروع پردازش، «ثبت ورود کالا» را بزنید.`,
                  );
                }}
              >
                افزودن ردیف‌های معتبر به فرم
              </Button>
            ) : null}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}

const INBOUND_RECEIPT_DRAFT_KEY = "asama:warehouse:inbound:draft";

function writeInboundReceiptDraft(
  values: Omit<InboundReceiptDraftState, "savedAt">,
) {
  const savedAt = new Date().toISOString();
  window.localStorage.setItem(
    INBOUND_RECEIPT_DRAFT_KEY,
    JSON.stringify({ ...values, savedAt } satisfies InboundReceiptDraftState),
  );
  return savedAt;
}

function readInboundReceiptDraft(
  products: Product[],
  stocks: SepidarStock[],
): InboundReceiptDraftState | null {
  try {
    const raw = window.localStorage.getItem(INBOUND_RECEIPT_DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Partial<InboundReceiptDraftState>;
    const productIds = new Set(products.map((product) => product.objectId));
    const stockIds = new Set(stocks.map((stock) => stock.objectId));
    if (!draft.selectedStockId || !stockIds.has(draft.selectedStockId))
      return null;
    const groups = (Array.isArray(draft.groups) ? draft.groups : [])
      .filter((group) => productIds.has(String(group?.productObjectId || "")))
      .map((group) => ({
        rowId: String(group.rowId || `${Date.now()}-${Math.random()}`),
        productObjectId: String(group.productObjectId),
        units: (Array.isArray(group.units) ? group.units : []).map((unit) => ({
          rowId: String(unit.rowId || `${Date.now()}-${Math.random()}`),
          productIdentifier: String(unit.productIdentifier || ""),
          serialNumber: String(unit.serialNumber || ""),
          trackingCode: String(unit.trackingCode || ""),
        })),
      }));
    if (!groups.length) return null;
    return {
      groups,
      selectedStockId: draft.selectedStockId,
      notes: typeof draft.notes === "string" ? draft.notes : "",
      supplierName:
        typeof draft.supplierName === "string" ? draft.supplierName : "",
      savedAt: draft.savedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function createEmptyUnit(productIdentifier = ""): ReceiptUnitDraft {
  return {
    rowId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    productIdentifier,
    serialNumber: "",
    trackingCode: "",
  };
}

function createEmptyGroup(
  productObjectId: string,
  productIdentifier = "",
): ReceiptGroupDraft {
  return {
    rowId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    productObjectId,
    units: [createEmptyUnit(productIdentifier)],
  };
}

function getProductIdentifier(product?: Product): string {
  const property = product?.sepidarPropertyValues?.find(
    (item) => Number(item.PropertyRef) === 3,
  );
  return property?.Value === null || property?.Value === undefined
    ? ""
    : normalizeDigits(String(property.Value).trim());
}

function countCompletedUnits(
  units: ReceiptUnitDraft[],
  productIdentifierRequired: boolean,
): number {
  return units.filter((unit) =>
    Boolean(
      (!productIdentifierRequired ||
        normalizeDigits(unit.productIdentifier.trim())) &&
      (normalizeDigits(unit.serialNumber.trim()) ||
        normalizeDigits(unit.trackingCode.trim())),
    ),
  ).length;
}

function downloadInboundImportTemplate() {
  const blob = new Blob(["\uFEFFشناسه محصول,سریال محصول,کد رهگیری\r\n"], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "inbound-template.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function downloadMultiImportReport(
  rows: Array<{ rowNumber: number; reason: string }>,
) {
  const content = [
    "ردیف,خطا",
    ...rows.map(
      (row) => `${row.rowNumber},\"${row.reason.replace(/\"/g, '\"\"')}\"`,
    ),
  ].join("\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "inbound-import-errors.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#FBFCFD] p-3">
      <dt className="text-xs text-[#6B7280]">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-[#1F3A5F]">{value}</dd>
    </div>
  );
}

function formatInboundSubmitError(error: unknown): string {
  const baseMessage = getErrorMessage(error);
  const details =
    error && typeof error === "object"
      ? extractDuplicateDetails((error as { details?: unknown }).details)
      : [];
  if (!details.length) return baseMessage;
  return `${baseMessage}\n${details
    .map((duplicate) => {
      const fieldLabel =
        duplicate.field === "serialNumber" ? "سریال" : "کد رهگیری";
      const productName = duplicate.existingProductName || "کالا";
      const stockTitle = duplicate.existingStockTitle
        ? ` در ${duplicate.existingStockTitle}`
        : "";
      const receiptCode = duplicate.existingReceiptCode
        ? formatFaDigits(duplicate.existingReceiptCode)
        : "-";
      const value = duplicate.value
        ? ` (${formatFaDigits(duplicate.value)})`
        : "";
      const rowLabel = Number.isInteger(duplicate.inputRowIndex)
        ? `، ردیف ${formatFaDigits(String(duplicate.inputRowIndex + 1))}`
        : "";
      return `${fieldLabel}${value} قبلاً برای ${productName}${stockTitle} در رسید ${receiptCode}${rowLabel} ثبت شده است.`;
    })
    .join("\n")}`;
}

function extractInboundValidationFieldErrors(
  error: unknown,
): ValidationFieldError[] {
  if (!error || typeof error !== "object") return [];
  const details = (error as { details?: unknown }).details;
  return extractValidationFieldErrors(details);
}

function buildInboundFieldErrors(
  validationErrors: ValidationFieldError[],
  groups: ReceiptGroupDraft[],
): InboundFieldErrorState {
  const flattened = groups.flatMap((group) =>
    group.units.map((unit) => ({
      groupRowId: group.rowId,
      unitRowId: unit.rowId,
    })),
  );

  return validationErrors.reduce<InboundFieldErrorState>((result, error) => {
    const mappedUnit = flattened[error.rowIndex];
    if (!mappedUnit) return result;
    result[mappedUnit.unitRowId] = {
      ...result[mappedUnit.unitRowId],
      [normalizeInboundFieldName(error.field)]: error.message,
    };
    return result;
  }, {});
}

function buildInboundGroupErrors(
  validationErrors: ValidationFieldError[],
  groups: ReceiptGroupDraft[],
): Record<string, string> {
  const flattened = groups.flatMap((group) =>
    group.units.map((unit) => ({
      groupRowId: group.rowId,
      unitRowId: unit.rowId,
    })),
  );
  return validationErrors.reduce<Record<string, string>>((result, error) => {
    const mappedUnit = flattened[error.rowIndex];
    if (!mappedUnit) return result;
    const field = normalizeInboundFieldName(error.field);
    if (!result[mappedUnit.groupRowId]) {
      result[mappedUnit.groupRowId] = error.message;
    }
    if (field === "productIdentifier") {
      result[mappedUnit.groupRowId] = error.message;
    }
    return result;
  }, {});
}

function normalizeInboundFieldName(
  field: string,
): "productIdentifier" | "serialNumber" | "trackingCode" {
  if (
    field === "serialNumber" ||
    field === "trackingCode" ||
    field === "productIdentifier"
  ) {
    return field;
  }
  return "productIdentifier";
}

function FieldMessage({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs leading-6 text-[#B45309]">{message}</p>;
}

function focusFirstInboundFieldError(
  groups: ReceiptGroupDraft[],
  errors: InboundFieldErrorState,
) {
  if (!Object.keys(errors).length) return;
  requestAnimationFrame(() => {
    for (const group of groups) {
      for (const unit of group.units) {
        const error = errors[unit.rowId];
        if (!error) continue;
        const fieldOrder: Array<keyof typeof error> = [
          "productIdentifier",
          "serialNumber",
          "trackingCode",
        ];
        const nextField = fieldOrder.find((field) => Boolean(error[field]));
        if (!nextField) continue;
        const selector = `[data-unit-row-id="${unit.rowId}"][data-inbound-field="${nextField}"] input, [data-unit-row-id="${unit.rowId}"][data-inbound-field="${nextField}"] button`;
        const element = document.querySelector(selector) as HTMLElement | null;
        if (element) {
          element.focus();
          element.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
    }
  });
}
