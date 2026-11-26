"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { listOrders } from "@/lib/api/orders";
import { formatDateTime } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { useResource } from "@/lib/useResource";
import { OrderStatusBadge } from "./OrderStatusBadge";

export const ORDERS_PAGE_SIZE = 10;

/** The user's orders, newest first (the API sorts), one page at a time. */
export function OrderHistory({ pageSize = ORDERS_PAGE_SIZE }: { pageSize?: number }) {
  const [page, setPage] = useState(1);
  const state = useResource(`orders:${page}:${pageSize}`, (signal) =>
    listOrders({ page, pageSize }, signal),
  );

  let content;
  if (state.status === "loading") {
    content = <Spinner label="Loading orders" />;
  } else if (state.status === "error") {
    content = (
      <div className="stack">
        <ErrorAlert error={state.error} />
        <div>
          <Button variant="secondary" onClick={state.reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else if (state.data.total === 0 || state.data.items.length === 0) {
    content =
      state.data.total > 0 ? (
        <div className="stack-sm">
          <p>There are no orders on this page.</p>
          <div>
            <Button variant="secondary" onClick={() => setPage(1)}>
              Go to the first page
            </Button>
          </div>
        </div>
      ) : (
        <div className="stack-sm">
          <p>You have not confirmed any order yet.</p>
          <p>
            <Link href="/quotations">See your quotations</Link>
          </p>
        </div>
      );
  } else {
    const { items, total, page_size: size } = state.data;
    content = (
      <>
        <ul className="quotation-list" aria-label="Orders">
          {items.map((order) => (
            <li key={order.id} className="quotation-row">
              <div className="stack-sm">
                <Link href={`/orders/${encodeURIComponent(order.id)}`} className="quotation-link">
                  {order.product_name ?? "Order"}
                </Link>
                <span className="muted">Confirmed {formatDateTime(order.confirmed_at)}</span>
              </div>
              <div className="quotation-meta">
                {order.total_price ? (
                  <span className="quotation-price">
                    {formatMoney(order.total_price.amount, order.total_price.currency)}
                  </span>
                ) : null}
                <OrderStatusBadge status={order.status} />
              </div>
            </li>
          ))}
        </ul>
        <nav className="pagination" aria-label="Pagination">
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current - 1)}
            disabled={page <= 1}
          >
            Previous
          </Button>
          <span aria-live="polite">
            Page {state.data.page} ({total} {total === 1 ? "order" : "orders"})
          </span>
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current + 1)}
            disabled={page * size >= total}
          >
            Next
          </Button>
        </nav>
      </>
    );
  }

  return (
    <div className="stack">
      <h1>My orders</h1>
      {content}
    </div>
  );
}
