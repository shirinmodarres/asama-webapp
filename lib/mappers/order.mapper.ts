import {
  getOrderStatusLabel,
  getWarehouseStatusLabel,
  normalizeOrderStatus as normalizeOrderStatusCode,
} from "@/lib/domain/statuses";
import {
  getCancelReasonLabel,
  getReviewReasonLabel,
  getShipmentStopReasonLabel,
} from "@/lib/domain/order-action-reasons";
import {
  mapCustomerAddressDto,
  mapCustomerDto,
} from "@/lib/mappers/customer.mapper";
import {
  toArray,
  toBooleanValue,
  toNullableString,
  toNumberValue,
  toRecord,
  toStringValue,
} from "@/lib/mappers/mapper-utils";
import { mapNajaCenterSummaryDto } from "@/lib/mappers/naja-center.mapper";
import type {
  FulfillmentStatus,
  Order,
  OrderItem,
  OrderType,
  QuotationStatus,
} from "@/lib/models/order.model";
import { normalizeDigits, normalizePhone } from "@/lib/utils/number-format";

export function mapOrderDto(dto: unknown): Order {
  const record = toRecord(dto);
  const customerRecord = toRecord(record.customer);
  const customer = isObjectRecord(record.customer)
    ? mapCustomerDto(record.customer)
    : null;
  const addressRecord = toRecord(
    record.deliveryAddress ?? record.customerAddress ?? record.address,
  );
  const deliveryAddressSource =
    record.deliveryAddress ?? record.customerAddress ?? record.address;
  const deliveryAddress = isObjectRecord(deliveryAddressSource)
    ? mapCustomerAddressDto(deliveryAddressSource, record.customer)
    : null;
  const resolvedCustomerAddress = isObjectRecord(record.customerAddress)
    ? mapCustomerAddressDto(record.customerAddress, record.customer)
    : null;

  const shipmentStopReasonCode = toNullableString(
    record.shipmentStopReasonCode,
  );
  const reviewReasonCode = toNullableString(record.reviewReasonCode);
  const cancelReasonCode = toNullableString(record.cancelReasonCode);
  const holdReason = toNullableString(record.holdReason);
  const cancelReason = toNullableString(record.cancelReason);
  const orderStatus = normalizeOrderStatus(toStringValue(record.orderStatus));
  const saleTypeRecord = toRecord(record.saleType);

  return {
    objectId: toStringValue(record.objectId),
    id: toStringValue(record.id) || toStringValue(record.objectId),
    code: toStringValue(record.code),
    orderType: mapOrderType(record.orderType),
    createdByName: toNullableString(record.createdByName),
    expertUserId: toNullableString(record.expertUserId),
    customerName: toNullableString(
      record.customerName ?? customerRecord.fullName,
    ),
    customer,
    customerObjectId: toNullableString(
      record.customerObjectId ?? customerRecord.objectId,
    ),
    salesTypeObjectId: toNullableString(
      record.salesTypeObjectId ?? saleTypeRecord.objectId ?? record.saleTypeObjectId,
    ),
    salesTypeTitle: toNullableString(
      record.salesTypeTitle ?? record.saleTypeTitle ?? saleTypeRecord.title,
    ),
    salesTypeInternalCode:
      record.salesTypeInternalCode === undefined ||
      record.salesTypeInternalCode === null
        ? record.saleTypeCode === undefined || record.saleTypeCode === null
          ? null
          : toNumberValue(record.saleTypeCode)
        : toNumberValue(record.salesTypeInternalCode),
    salesTypeSepidarCode:
      record.salesTypeSepidarCode === undefined ||
      record.salesTypeSepidarCode === null
        ? record.sepidarSaleTypeId === undefined || record.sepidarSaleTypeId === null
          ? null
          : toNumberValue(record.sepidarSaleTypeId)
        : toNumberValue(record.salesTypeSepidarCode),
    sepidarCustomerId:
      record.sepidarCustomerId === undefined || record.sepidarCustomerId === null
        ? null
        : toStringValue(record.sepidarCustomerId),
    sepidarCustomerCode: toNullableString(record.sepidarCustomerCode),
    customerAddressObjectId: toNullableString(
      record.customerAddressObjectId ?? addressRecord.objectId,
    ),
    customerAddressId:
      record.customerAddressId === undefined || record.customerAddressId === null
        ? null
        : toNumberValue(record.customerAddressId),
    selectedCustomerAddressId:
      record.selectedCustomerAddressId === undefined ||
      record.selectedCustomerAddressId === null
        ? null
        : toNumberValue(record.selectedCustomerAddressId),
    customerAddressTitle: toNullableString(record.customerAddressTitle),
    customerAddressText: toNullableString(record.customerAddressText),
    selectedCustomerAddressText: toNullableString(
      record.selectedCustomerAddressText ?? record.customerAddressText,
    ),
    customerAddressZipCode: toNullableString(record.customerAddressZipCode),
    customerAddressCityRef:
      record.customerAddressCityRef === undefined ||
      record.customerAddressCityRef === null
        ? null
        : toNumberValue(record.customerAddressCityRef),
    customerAddressPathRef:
      record.customerAddressPathRef === undefined ||
      record.customerAddressPathRef === null
        ? null
        : toNumberValue(record.customerAddressPathRef),
    customerAddressIsMain:
      record.customerAddressIsMain === undefined ||
      record.customerAddressIsMain === null
        ? null
        : toBooleanValue(record.customerAddressIsMain),
    saleTypeObjectId: toNullableString(
      record.saleTypeObjectId ?? record.salesTypeObjectId ?? saleTypeRecord.objectId,
    ),
    sepidarSaleTypeId:
      record.sepidarSaleTypeId === undefined || record.sepidarSaleTypeId === null
        ? (record.salesTypeSepidarCode === undefined || record.salesTypeSepidarCode === null
          ? null
          : toNumberValue(record.salesTypeSepidarCode))
        : toNumberValue(record.sepidarSaleTypeId),
    saleTypeTitle: toNullableString(
      record.saleTypeTitle ?? record.salesTypeTitle ?? saleTypeRecord.title,
    ),
    salesType: record.salesType || record.salesTypeObjectId || record.salesTypeTitle
      ? {
          objectId: toNullableString(
            record.salesTypeObjectId ?? record.saleTypeObjectId ?? saleTypeRecord.objectId,
          ),
          title: toNullableString(
            record.salesTypeTitle ?? record.saleTypeTitle ?? saleTypeRecord.title,
          ),
          internalCode:
            record.salesTypeInternalCode === undefined ||
            record.salesTypeInternalCode === null
              ? (record.saleTypeCode === undefined || record.saleTypeCode === null
                ? null
                : toNumberValue(record.saleTypeCode))
              : toNumberValue(record.salesTypeInternalCode),
          sepidarCode:
            record.salesTypeSepidarCode === undefined ||
            record.salesTypeSepidarCode === null
              ? (record.sepidarSaleTypeId === undefined || record.sepidarSaleTypeId === null
                ? null
                : toNumberValue(record.sepidarSaleTypeId))
              : toNumberValue(record.salesTypeSepidarCode),
        }
      : null,
    saleType:
      record.saleType || record.sepidarSaleTypeId !== undefined || record.saleTypeTitle || record.salesTypeTitle
      ? {
            objectId: toNullableString(
              record.saleTypeObjectId ?? record.salesTypeObjectId ?? saleTypeRecord.objectId,
            ),
            sepidarSaleTypeId:
            record.sepidarSaleTypeId === undefined ||
            record.sepidarSaleTypeId === null
              ? (record.salesTypeSepidarCode === undefined || record.salesTypeSepidarCode === null
                ? null
                : toNumberValue(record.salesTypeSepidarCode))
              : toNumberValue(record.sepidarSaleTypeId),
            title: toNullableString(record.saleTypeTitle ?? record.salesTypeTitle ?? saleTypeRecord.title),
          }
      : null,
    priceListId: toNullableString(record.priceListId),
    priceListTitle: toNullableString(record.priceListTitle),
    priceListType: toNullableString(record.priceListType),
    priceListBrand: toNullableString(record.priceListBrand),
    priceList: toRecord(record.priceList)?.objectId || record.priceListId
      ? {
          objectId: toNullableString(
            toRecord(record.priceList).objectId ?? record.priceListId,
          ),
          id: toNullableString(toRecord(record.priceList).id ?? record.priceListId),
          title: toNullableString(
            toRecord(record.priceList).title ?? record.priceListTitle,
          ),
          name: toNullableString(
            toRecord(record.priceList).name ??
              toRecord(record.priceList).title ??
              record.priceListTitle,
          ),
          typeCode: toNullableString(
            toRecord(record.priceList).typeCode ?? record.priceListType,
          ),
          brandName: toNullableString(
            toRecord(record.priceList).brandName ?? record.priceListBrand,
          ),
        }
      : null,
    warehouseId: toNullableString(
      record.warehouseId ??
        record.warehouseObjectId ??
        toRecord(record.warehouse).objectId,
    ),
    warehouseName: toNullableString(
      record.warehouseName ?? toRecord(record.warehouse).name,
    ),
    warehouseType: toNullableString(
      record.warehouseType ?? toRecord(record.warehouse).type,
    ),
    stockObjectId: toNullableString(
      record.stockObjectId ?? toRecord(record.stock).objectId,
    ),
    stockCode:
      record.stockCode === undefined || record.stockCode === null
        ? (toRecord(record.stock).code === undefined || toRecord(record.stock).code === null
          ? null
          : toNumberValue(toRecord(record.stock).code))
        : toNumberValue(record.stockCode),
    sepidarStockId:
      record.sepidarStockId === undefined || record.sepidarStockId === null
        ? null
        : toNumberValue(record.sepidarStockId),
    stockTitle: toNullableString(
      record.stockTitle ?? toRecord(record.stock).title,
    ),
    selectedStockTitles: toArray(record.selectedStockTitles)
      .map(toStringValue)
      .filter(Boolean),
    retailStockObjectIds: toArray(record.retailStockObjectIds)
      .map(toStringValue)
      .filter(Boolean),
    retailOrderItemObjectIds: toArray(record.retailOrderItemObjectIds)
      .map(toStringValue)
      .filter(Boolean),
    retailPendingOrderItemObjectIds: toArray(record.retailPendingOrderItemObjectIds)
      .map(toStringValue)
      .filter(Boolean),
    retailExitSlips: toArray(record.retailExitSlips).map((value) => {
      const slip = toRecord(value);
      return { objectId: toStringValue(slip.objectId), slipCode: toStringValue(slip.slipCode) };
    }).filter((slip) => Boolean(slip.objectId)),
    retailExitAvailable:
      typeof record.retailExitAvailable === "boolean"
        ? record.retailExitAvailable
        : undefined,
    retailFulfillmentStatus: toNullableString(record.retailFulfillmentStatus) as
      | "pending"
      | "partial"
      | "completed"
      | "not_applicable"
      | undefined,
    retailAllocatedQuantity: toNumberValue(record.retailAllocatedQuantity),
    retailDispatchedQuantity: toNumberValue(record.retailDispatchedQuantity),
    retailRemainingQuantity: toNumberValue(record.retailRemainingQuantity),
    warehouseExitAvailable:
      typeof record.warehouseExitAvailable === "boolean"
        ? record.warehouseExitAvailable
        : undefined,
    warehouseStockObjectIds: toArray(record.warehouseStockObjectIds)
      .map(toStringValue)
      .filter(Boolean),
    warehouseFulfillment: isObjectRecord(record.warehouseFulfillment)
      ? {
          stocks: toArray(toRecord(record.warehouseFulfillment).stocks)
            .map((stock) => {
              const stockRecord = toRecord(stock);
              return {
                stockObjectId: toStringValue(stockRecord.stockObjectId),
                sepidarStockId:
                  stockRecord.sepidarStockId === undefined || stockRecord.sepidarStockId === null
                    ? null
                    : toNumberValue(stockRecord.sepidarStockId),
                stockTitle: toNullableString(stockRecord.stockTitle),
                responsibleRole: (stockRecord.responsibleRole === "store_sales_expert"
                  ? "store_sales_expert"
                  : "warehouse") as "warehouse" | "store_sales_expert",
                allocatedQuantity: toNumberValue(stockRecord.allocatedQuantity),
                dispatchedQuantity: toNumberValue(stockRecord.dispatchedQuantity),
                remainingQuantity: toNumberValue(stockRecord.remainingQuantity),
              };
            })
            .filter((stock) => Boolean(stock.stockObjectId)),
          warehouseStockObjectIds: toArray(toRecord(record.warehouseFulfillment).warehouseStockObjectIds)
            .map(toStringValue)
            .filter(Boolean),
          warehouseRemainingQuantity: toNumberValue(toRecord(record.warehouseFulfillment).warehouseRemainingQuantity),
          retailRemainingQuantity: toNumberValue(toRecord(record.warehouseFulfillment).retailRemainingQuantity),
        }
      : undefined,
    recipientFirstName: toNullableString(record.recipientFirstName),
    recipientLastName: toNullableString(record.recipientLastName),
    recipientNationalId: normalizeNullableDigits(record.recipientNationalId),
    recipientMobile: normalizeNullablePhone(record.recipientMobile),
    externalOrderNumber: normalizeNullableDigits(record.externalOrderNumber),
    najaOrderNumber: normalizeNullableDigits(
      record.najaOrderNumber ?? record.externalOrderNumber,
    ),
    najaPurchaseDate: toNullableString(record.najaPurchaseDate),
    sepidarQuotationDate: toNullableString(record.sepidarQuotationDate),
    customerNationalId: normalizeNullableDigits(
      record.customerNationalId ??
        record.nationalId ??
        customerRecord.nationalId,
    ),
    customerMobile: normalizeNullablePhone(
      record.customerMobile ??
        record.customerPhone ??
        record.phoneNumber ??
        customerRecord.mobile ??
        customerRecord.phone,
    ),
    customerPhone: normalizeNullablePhone(
      record.customerPhone ??
        record.customerMobile ??
        record.phoneNumber ??
        customerRecord.phone ??
        customerRecord.mobile,
    ),
    customerAddress: toNullableString(
      resolvedCustomerAddress?.fullAddress ??
        resolvedCustomerAddress?.address ??
        resolvedCustomerAddress?.fullAddress ??
        record.customerAddressSnapshot ??
        (typeof record.customerAddress === "string"
          ? record.customerAddress
          : undefined) ??
        record.deliveryFullAddress ??
        record.fullAddress ??
        addressRecord.fullAddress,
    ),
    deliveryAddressTitle: toNullableString(
      record.deliveryAddressTitle ?? addressRecord.title,
    ),
    deliveryProvince: toNullableString(
      record.deliveryProvince ?? addressRecord.province,
    ),
    deliveryCity: toNullableString(record.deliveryCity ?? addressRecord.city),
    deliveryCounty: toNullableString(
      record.deliveryCounty ?? addressRecord.county,
    ),
    deliveryFullAddress: toNullableString(
      record.deliveryFullAddress ??
        resolvedCustomerAddress?.fullAddress ??
        resolvedCustomerAddress?.address ??
        record.customerAddressSnapshot ??
        (typeof record.customerAddress === "string"
          ? record.customerAddress
          : undefined) ??
        record.fullAddress ??
        addressRecord.fullAddress,
    ),
    deliveryPostalCode: normalizeNullableDigits(
      record.deliveryPostalCode ?? addressRecord.postalCode,
    ),
    deliveryPlaque: normalizeNullableDigits(
      record.deliveryPlaque ?? addressRecord.plaque,
    ),
    deliveryUnit: normalizeNullableDigits(
      record.deliveryUnit ?? addressRecord.unit,
    ),
    receiverFullName: toNullableString(
      record.receiverFullName ??
        record.receiverName ??
        addressRecord.receiverFullName ??
        addressRecord.receiverName,
    ),
    receiverPhone: normalizeNullablePhone(
      record.receiverPhone ?? addressRecord.receiverPhone,
    ),
    deliveryAddress,
    orderStatus,
    orderStatusLabel: getOrderStatusLabel(orderStatus),
    warehouseStatus: toStringValue(record.warehouseStatus),
    warehouseStatusLabel: getWarehouseStatusLabel(
      toStringValue(record.warehouseStatus),
    ),
    fulfillmentStatus: mapFulfillmentStatus(record.fulfillmentStatus),
    fulfillmentStatusLabel: getFulfillmentStatusLabel(
      mapFulfillmentStatus(record.fulfillmentStatus),
    ),
    holdReason,
    heldByName: toNullableString(record.heldByName),
    heldAt: toNullableString(record.heldAt),
    shipmentStopReasonCode,
    shipmentStopReasonLabel:
      toNullableString(record.shipmentStopReasonLabel) ||
      getShipmentStopReasonLabel(shipmentStopReasonCode) ||
      holdReason,
    shipmentStoppedByName: toNullableString(
      record.shipmentStoppedByName ?? record.heldByName,
    ),
    shipmentStoppedAt: toNullableString(
      record.shipmentStoppedAt ?? record.heldAt,
    ),
    reviewReasonCode,
    reviewReasonLabel:
      toNullableString(record.reviewReasonLabel) ||
      getReviewReasonLabel(reviewReasonCode) ||
      (orderStatus === "needs_review"
        ? toNullableString(record.cancelReasonLabel) || cancelReason
        : null),
    reviewRequestedByName: toNullableString(record.reviewRequestedByName),
    reviewRequestedAt: toNullableString(record.reviewRequestedAt),
    reviewResolvedByName: toNullableString(record.reviewResolvedByName),
    reviewResolvedAt: toNullableString(record.reviewResolvedAt),
    reviewExpiresAt: toNullableString(record.reviewExpiresAt),
    reviewRemainingMs:
      record.reviewRemainingMs === null ||
      record.reviewRemainingMs === undefined
        ? null
        : toNumberValue(record.reviewRemainingMs),
    financialApprovalStatus: toNullableString(record.financialApprovalStatus) as
      | "pending"
      | "approved"
      | "needs_correction"
      | null,
    financialApprovalStatusLabel: toNullableString(record.financialApprovalStatusLabel),
    financialApprovalStage: toNullableString(record.financialApprovalStage) as
      | "sales_accountant"
      | "treasurer"
      | "systems_expert"
      | "sales_manager"
      | "systems_transfer"
      | null,
    financialApprovalStageLabel: toNullableString(record.financialApprovalStageLabel),
    financialApprovedAt: toNullableString(record.financialApprovedAt),
    financialApprovedBy: toNullableString(record.financialApprovedBy),
    financialCorrectionReasonCode: toNullableString(record.financialCorrectionReasonCode),
    financialCorrectionReasonLabel: toNullableString(record.financialCorrectionReasonLabel),
    financialCorrectionReason: toNullableString(record.financialCorrectionReason),
    financialReturnedAt: toNullableString(record.financialReturnedAt),
    financialReturnedBy: toNullableString(record.financialReturnedBy),
    sourceLabel: toNullableString(record.sourceLabel),
    discountPercentage: toNumberValue(record.discountPercentage),
    salesRequestSubtotal: toNumberValue(record.salesRequestSubtotal),
    salesRequestDiscountTotal: toNumberValue(
      record.salesRequestDiscountTotal ?? record.salesRequestDeductionTotal,
    ),
    salesRequestTaxAmount: toNumberValue(record.salesRequestTaxAmount),
    salesRequestTotalWithTax: toNumberValue(
      record.salesRequestTotalWithTax ?? record.salesRequestFinalTotal,
    ),
    notes: toNullableString(record.notes),
    editedByUserId: toNullableString(record.editedByUserId),
    editedByName: toNullableString(record.editedByName),
    editedAt: toNullableString(record.editedAt),
    changedFields: toArray(record.changedFields)
      .map(toStringValue)
      .filter(Boolean),
    cancelReasonCode,
    cancelReasonLabel:
      toNullableString(record.cancelReasonLabel) ||
      getCancelReasonLabel(cancelReasonCode) ||
      cancelReason,
    cancelledByName: toNullableString(record.cancelledByName),
    cancelledAt: toNullableString(record.cancelledAt),
    cancelReason,
    voidedBySystem: Boolean(record.voidedBySystem),
    voidedAt: toNullableString(record.voidedAt),
    voidReason: toNullableString(record.voidReason),
    returnReason: toNullableString(record.returnReason),
    sepidarQuotationId:
      record.sepidarQuotationId === undefined || record.sepidarQuotationId === null
        ? null
        : toNumberValue(record.sepidarQuotationId),
    sepidarQuotationNumber:
      record.sepidarQuotationNumber === undefined ||
      record.sepidarQuotationNumber === null
        ? null
        : toStringValue(record.sepidarQuotationNumber),
    quotationStatus: mapQuotationStatus(
      record.quotationStatus,
      record.sepidarIntegrationStatus,
      record.sepidarQuotationId,
    ),
    quotationSyncStatus: toNullableString(record.quotationSyncStatus ?? record.quotationStatus),
    sepidarIntegrationStatus: toNullableString(record.sepidarIntegrationStatus),
    quotationSyncError: toNullableString(record.quotationSyncError),
    sepidarLastError: toNullableString(record.sepidarLastError),
    approvedBy: toNullableString(record.approvedBy),
    exitSlipObjectId: toNullableString(record.exitSlipObjectId),
    exitSlipNumber: toNullableString(record.exitSlipNumber),
    exitSlipIssuedAt: toNullableString(record.exitSlipIssuedAt),
    exitSlips: toArray(record.exitSlips).map((value) => {
      const slip = toRecord(value);
      return {
        objectId: toStringValue(slip.objectId ?? slip.id),
        slipCode: normalizeDigits(toStringValue(slip.slipCode ?? slip.exitSlipNumber)),
        status: toStringValue(slip.status) || "issued",
        issuedAt: toNullableString(slip.issuedAt),
        deliveryConfirmed: slip.deliveryConfirmed === true,
        cancelledAt: toNullableString(slip.cancelledAt),
        cancelledByName: toNullableString(slip.cancelledByName),
        cancelReason: toNullableString(slip.cancelReason),
      };
    }).filter((slip) => slip.objectId),
    internalInvoiceObjectId: toNullableString(record.internalInvoiceObjectId),
    internalInvoiceNumber: toNullableString(record.internalInvoiceNumber),
    modCenterInvoiceObjectId: toNullableString(record.modCenterInvoiceObjectId),
    modCenterInvoiceNumber: toNullableString(record.modCenterInvoiceNumber),
    accountingStatus: toNullableString(record.accountingStatus),
    inventoryReservationStatus: toNullableString(record.inventoryReservationStatus),
    storePaymentMethod: toNullableString(record.storePaymentMethod) as "cash" | "credit" | null,
    storePaymentTerms: toNullableString(record.storePaymentTerms),
    canEdit: toBooleanValue(record.canEdit),
    canCancel: toBooleanValue(record.canCancel),
    editBlockedReason: toNullableString(record.editBlockedReason),
    createdAt: toStringValue(record.createdAt),
    updatedAt: toStringValue(record.updatedAt),
    najaCenter: mapNajaCenterSummaryDto(
      record.najaCenter ??
        record.center ??
        record.centerInfo ??
        record.najaCenterInfo,
      record,
    ),
    items: toArray(record.items).map(mapOrderItemDto),
  };
}

export function mapOrderListDto(dto: unknown): Order[] {
  return Array.isArray(dto) ? dto.map(mapOrderDto) : [];
}

function mapOrderItemDto(dto: unknown): OrderItem {
  const record = toRecord(dto);
  const productRecord = toRecord(record.product);

  return {
    objectId: toStringValue(record.objectId),
    productId: toStringValue(
      record.productObjectId ?? record.productId ?? productRecord.objectId,
    ),
    sepidarItemId:
      record.sepidarItemId === undefined || record.sepidarItemId === null
        ? null
        : toNumberValue(record.sepidarItemId),
    productSku: toStringValue(record.productSku ?? productRecord.sku),
    productName: toStringValue(record.productName ?? productRecord.name),
    brand: toStringValue(record.brand ?? productRecord.brand),
    brandName: toNullableString(
      record.brandName ?? productRecord.brandName ?? record.brand ?? productRecord.brand,
    ),
    quantity: toNumberValue(record.quantity),
    dispatchedQuantity: toNumberValue(record.dispatchedQuantity),
    unitPrice: toNumberValue(record.unitPrice),
    priceListId: toNullableString(record.priceListId),
    priceListItemId: toNullableString(record.priceListItemId),
    pricingSource: toNullableString(record.pricingSource),
    productIdentifier: normalizeNullableDigits(record.productIdentifier),
    trackingCode: normalizeNullableDigits(record.trackingCode),
    stockObjectId: toNullableString(record.stockObjectId),
    sepidarStockId:
      record.sepidarStockId === undefined || record.sepidarStockId === null
        ? null
        : toNumberValue(record.sepidarStockId),
    stockAllocations: toArray(record.stockAllocations).map((allocation) => {
      const value = toRecord(allocation);
      return {
        stockObjectId: toNullableString(value.stockObjectId),
        sepidarStockId:
          value.sepidarStockId === undefined || value.sepidarStockId === null
            ? null
            : toNumberValue(value.sepidarStockId),
        stockTitle: toNullableString(value.stockTitle),
        quantity: toNumberValue(value.quantity),
      };
    }),
  };
}

function mapOrderType(value: unknown): OrderType {
  if (value === "store") return "store";
  return value === "naja" ? "naja" : "normal";
}

function normalizeOrderStatus(value: string): string {
  return normalizeOrderStatusCode(value) || "pending_financial_approval";
}

function mapFulfillmentStatus(value: unknown): FulfillmentStatus {
  return value === "onHold" ? "onHold" : "normal";
}

function mapQuotationStatus(
  value: unknown,
  integrationStatus: unknown,
  quotationId: unknown,
): QuotationStatus {
  const explicit = toStringValue(value);
  if (explicit === "created") return "success";
  if (explicit === "success" || explicit === "failed" || explicit === "pending" || explicit === "pending_verification" || explicit === "dry_run") {
    return explicit;
  }

  const integration = toStringValue(integrationStatus);
  if (integration === "quotation_failed" || integration === "failed") {
    return "failed";
  }
  if (
    quotationId !== undefined &&
    quotationId !== null &&
    quotationId !== ""
  ) {
    return "success";
  }
  if (
    integration === "quotation_created" ||
    integration === "success"
  ) {
    return "success";
  }
  return "pending";
}

function getFulfillmentStatusLabel(status: FulfillmentStatus): string {
  return status === "onHold" ? "خروج متوقف شده" : "مجاز به خروج";
}

function normalizeNullableDigits(value: unknown): string | null {
  const text = toNullableString(value);
  return text ? normalizeDigits(text) : null;
}

function normalizeNullablePhone(value: unknown): string | null {
  const text = toNullableString(value);
  return text ? normalizePhone(text) : null;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object");
}
