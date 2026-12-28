export interface TransferSlipAwaitingSepidarItem {
  productObjectId: string | null;
  productName: string;
  productCode: string | null;
  quantity: number;
}

export interface TransferSlipAwaitingSepidar {
  objectId: string;
  slipCode: string;
  transferRequestId: string | null;
  sourceStockTitle: string;
  destinationStockTitle: string;
  quantity: number;
  items: TransferSlipAwaitingSepidarItem[];
  executedAt: string | null;
  executedByName: string | null;
  sepidarRecordedAt: string | null;
  sepidarRecordedByName: string | null;
}
