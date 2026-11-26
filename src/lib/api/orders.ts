import { apiFetch } from "./client";
import type { Order, OrderPage } from "./types";

/** The current user's orders, newest first. */
export function listOrders(
  params: { page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<OrderPage> {
  return apiFetch<OrderPage>("/orders", {
    query: { page: params.page, page_size: params.pageSize },
    signal,
  });
}

/** 404 for unknown ids and for orders of other users. */
export function getOrder(id: string, signal?: AbortSignal): Promise<Order> {
  return apiFetch<Order>(`/orders/${encodeURIComponent(id)}`, { signal });
}
