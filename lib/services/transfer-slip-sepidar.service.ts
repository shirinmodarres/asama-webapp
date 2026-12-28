import { httpClient } from "@/lib/api/http-client";
import {
  mapTransferSlipAwaitingSepidarDto,
  mapTransferSlipAwaitingSepidarListDto,
} from "@/lib/mappers/transfer-slip-sepidar.mapper";
import type { TransferSlipAwaitingSepidar } from "@/lib/models/transfer-slip-sepidar.model";

export async function listTransferSlipsAwaitingSepidar(): Promise<TransferSlipAwaitingSepidar[]> {
  const data = await httpClient.get<unknown>("/api/accounting/stock-transfer-slips/awaiting-sepidar");
  return mapTransferSlipAwaitingSepidarListDto(data);
}

export async function markTransferSlipRecordedInSepidar(objectId: string): Promise<TransferSlipAwaitingSepidar> {
  const data = await httpClient.post<unknown>(`/api/accounting/stock-transfer-slips/${objectId}/sepidar-recorded`);
  return mapTransferSlipAwaitingSepidarDto(data);
}
