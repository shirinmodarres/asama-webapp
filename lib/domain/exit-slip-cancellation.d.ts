import type { Order, OrderExitSlipSummary } from "@/lib/models/order.model";

type SlipState = Pick<OrderExitSlipSummary, "status" | "deliveryConfirmed">;

export function exitSlipStatusLabel(slip: SlipState): string;
export function canCancelExitSlip(order: Pick<Order, "orderType">, slip: SlipState): boolean;
