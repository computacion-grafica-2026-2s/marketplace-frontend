"use client";

import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { isApiError } from "@/lib/api/errors";
import { getOrder } from "@/lib/api/orders";
import { getQuotation } from "@/lib/api/quotations";
import type { Order } from "@/lib/api/types";
import { formatDateOnly, formatDateTimeWithZone } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { useResource } from "@/lib/useResource";
import { OrderStatusBadge } from "./OrderStatusBadge";

/** The order as the API returns it. `disclaimer` comes from the quotation and is shown only when it loads. */
export function OrderSummary({
  order,
  disclaimer,
  headingLevel = 1,
}: {
  order: Order;
  disclaimer?: string | null;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <div className="stack">
      <div className="detail-header">
        <Heading>{order.product_name ?? "Order"}</Heading>
        <OrderStatusBadge status={order.status} />
      </div>
      <Card title="Order">
        <dl className="definition-list">
          <div className="definition-row">
            <dt>Status</dt>
            <dd>
              <OrderStatusBadge status={order.status} />
            </dd>
          </div>
          <div className="definition-row">
            <dt>Confirmed on</dt>
            <dd>{formatDateTimeWithZone(order.confirmed_at)}</dd>
          </div>
          <div className="definition-row">
            <dt>Order reference</dt>
            <dd>
              <code>{order.id}</code>
            </dd>
          </div>
        </dl>
      </Card>
      <Card title="Price">
        {order.total_price ? (
          <p className="total-price">
            <span className="sr-only">Total price: </span>
            {formatMoney(order.total_price.amount, order.total_price.currency)}
          </p>
        ) : (
          <p className="muted">The price is not available.</p>
        )}
      </Card>
      <Card title="Delivery estimate">
        {order.estimated_delivery_date ? (
          <p className="estimate-date">
            Estimated delivery: <strong>{formatDateOnly(order.estimated_delivery_date)}</strong>
          </p>
        ) : (
          <p>
            <strong>Estimate unavailable</strong>
          </p>
        )}
        {disclaimer ? <p className="muted disclaimer">{disclaimer}</p> : null}
      </Card>
      <p>
        <Link href={`/quotations/${encodeURIComponent(order.quotation_id)}`}>
          View the quotation
        </Link>
      </p>
    </div>
  );
}

export function OrderDetail({ id }: { id: string }) {
  const state = useResource(id, async (signal) => {
    const order = await getOrder(id, signal);
    let disclaimer: string | null = null;
    try {
      disclaimer = (await getQuotation(order.quotation_id, signal)).estimate_disclaimer ?? null;
    } catch {
      // The disclaimer is optional extra text: the order is complete without it.
    }
    return { order, disclaimer };
  });

  if (state.status === "loading") return <Spinner label="Loading order" />;
  if (state.status === "error") {
    const notFound = isApiError(state.error) && state.error.status === 404;
    return (
      <div className="stack">
        {notFound ? (
          <Alert variant="error" title="Order not found">
            This order does not exist or is not yours.
          </Alert>
        ) : (
          <>
            <ErrorAlert error={state.error} />
            <div>
              <Button variant="secondary" onClick={state.reload}>
                Try again
              </Button>
            </div>
          </>
        )}
        <p>
          <Link href="/orders">My orders</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="stack">
      <p>
        <Link href="/orders">&larr; My orders</Link>
      </p>
      <OrderSummary order={state.data.order} disclaimer={state.data.disclaimer} />
    </div>
  );
}
