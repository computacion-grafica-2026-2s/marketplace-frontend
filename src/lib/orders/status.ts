import type { OrderStatusValue } from "@/lib/api/types";
import type { StatusTone } from "@/lib/quotations/status";

/** Customer-facing label of every order status. */
export const ORDER_STATUS_LABEL: Record<OrderStatusValue, string> = {
  CONFIRMED: "Confirmed",
  IN_PRODUCTION: "In production",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  RESERVATION_FAILED: "Reservation failed",
};

export const ORDER_STATUS_TONE: Record<OrderStatusValue, StatusTone> = {
  CONFIRMED: "success",
  IN_PRODUCTION: "progress",
  COMPLETED: "success",
  CANCELLED: "neutral",
  RESERVATION_FAILED: "error",
};

/** A status the UI does not know (a newer backend) gets a neutral badge with a generic label. */
export function orderStatusLabel(status: string): string {
  return ORDER_STATUS_LABEL[status as OrderStatusValue] ?? "Status unavailable";
}

export function orderStatusTone(status: string): StatusTone {
  return ORDER_STATUS_TONE[status as OrderStatusValue] ?? "neutral";
}
