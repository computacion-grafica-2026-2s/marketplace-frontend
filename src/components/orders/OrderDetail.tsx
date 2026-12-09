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
import { estimateDisclaimerText } from "@/lib/quotations/snapshotText";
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
        <Heading>{order.product_name ?? "Pedido"}</Heading>
        <OrderStatusBadge status={order.status} />
      </div>
      <Card title="Pedido">
        <dl className="definition-list">
          <div className="definition-row">
            <dt>Estado</dt>
            <dd>
              <OrderStatusBadge status={order.status} />
            </dd>
          </div>
          <div className="definition-row">
            <dt>Confirmado el</dt>
            <dd>{formatDateTimeWithZone(order.confirmed_at)}</dd>
          </div>
          <div className="definition-row">
            <dt>Referencia del pedido</dt>
            <dd>
              <code>{order.id}</code>
            </dd>
          </div>
        </dl>
      </Card>
      <Card title="Precio">
        {order.total_price ? (
          <p className="total-price">
            <span className="sr-only">Precio total: </span>
            {formatMoney(order.total_price.amount, order.total_price.currency)}
          </p>
        ) : (
          <p className="muted">El precio no está disponible.</p>
        )}
      </Card>
      <Card title="Entrega estimada">
        {order.estimated_delivery_date ? (
          <p className="estimate-date">
            Entrega estimada: <strong>{formatDateOnly(order.estimated_delivery_date)}</strong>
          </p>
        ) : (
          <p>
            <strong>Estimación no disponible</strong>
          </p>
        )}
        {disclaimer ? (
          <p className="muted disclaimer">{estimateDisclaimerText(disclaimer)}</p>
        ) : null}
      </Card>
      <p>
        <Link href={`/quotations/${encodeURIComponent(order.quotation_id)}`}>
          Ver la cotización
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

  if (state.status === "loading") return <Spinner label="Cargando pedido" />;
  if (state.status === "error") {
    const notFound = isApiError(state.error) && state.error.status === 404;
    return (
      <div className="stack">
        {notFound ? (
          <Alert variant="error" title="Pedido no encontrado">
            Este pedido no existe o no es tuyo.
          </Alert>
        ) : (
          <>
            <ErrorAlert error={state.error} />
            <div>
              <Button variant="secondary" onClick={state.reload}>
                Reintentar
              </Button>
            </div>
          </>
        )}
        <p>
          <Link href="/orders">Mis pedidos</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="stack">
      <p>
        <Link href="/orders">&larr; Mis pedidos</Link>
      </p>
      <OrderSummary order={state.data.order} disclaimer={state.data.disclaimer} />
    </div>
  );
}
