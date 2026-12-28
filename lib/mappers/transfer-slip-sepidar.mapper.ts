import {
  toArray,
  toNullableString,
  toNumberValue,
  toRecord,
  toStringValue,
} from "@/lib/mappers/mapper-utils";
import type { TransferSlipAwaitingSepidar } from "@/lib/models/transfer-slip-sepidar.model";
import { normalizeDigits } from "@/lib/utils/number-format";

export function mapTransferSlipAwaitingSepidarDto(dto: unknown): TransferSlipAwaitingSepidar {
  const record = toRecord(dto);
  return {
    objectId: toStringValue(record.objectId),
    slipCode: normalizeDigits(toStringValue(record.slipCode)),
    transferRequestId: toNullableString(record.transferRequestId),
    sourceStockTitle: toStringValue(record.sourceStockTitle),
    destinationStockTitle: toStringValue(record.destinationStockTitle),
    quantity: toNumberValue(record.quantity),
    items: toArray(record.items).map((value) => {
      const item = toRecord(value);
      return {
        productObjectId: toNullableString(item.productObjectId),
        productName: toStringValue(item.productName),
        productCode: toNullableString(item.productCode),
        quantity: toNumberValue(item.quantity),
      };
    }),
    executedAt: toNullableString(record.executedAt),
    executedByName: toNullableString(record.executedByName),
    sepidarRecordedAt: toNullableString(record.sepidarRecordedAt),
    sepidarRecordedByName: toNullableString(record.sepidarRecordedByName),
  };
}

export function mapTransferSlipAwaitingSepidarListDto(dto: unknown): TransferSlipAwaitingSepidar[] {
  return toArray(dto).map(mapTransferSlipAwaitingSepidarDto).filter((slip) => slip.objectId);
}
