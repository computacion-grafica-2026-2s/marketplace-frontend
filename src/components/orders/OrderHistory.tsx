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
    content = <Spinner label="Cargando pedidos" />;
  } else if (state.status === "error") {
    content = (
      <div className="stack">
        <ErrorAlert error={state.error} />
        <div>
          <Button variant="secondary" onClick={state.reload}>
            Reintentar
          </Button>
        </div>
      </div>
    );
  } else if (state.data.total === 0 || state.data.items.length === 0) {
    content =
      state.data.total > 0 ? (
        <div className="stack-sm">
          <p>No hay pedidos en esta página.</p>
          <div>
            <Button variant="secondary" onClick={() => setPage(1)}>
              Ir a la primera página
            </Button>
          </div>
        </div>
      ) : (
        <div className="stack-sm">
          <p>Aún no has confirmado ningún pedido.</p>
          <p>
            <Link href="/quotations">Ver tus cotizaciones</Link>
          </p>
        </div>
      );
  } else {
    const { items, total, page_size: size } = state.data;
    content = (
      <>
        <ul className="quotation-list" aria-label="Pedidos">
          {items.map((order) => (
            <li key={order.id} className="quotation-row">
              <div className="stack-sm">
                <Link href={`/orders/${encodeURIComponent(order.id)}`} className="quotation-link">
                  {order.product_name ?? "Pedido"}
                </Link>
                <span className="muted">Confirmado el {formatDateTime(order.confirmed_at)}</span>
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
        <nav className="pagination" aria-label="Paginación">
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current - 1)}
            disabled={page <= 1}
          >
            Anterior
          </Button>
          <span aria-live="polite">
            Página {state.data.page} ({total} {total === 1 ? "pedido" : "pedidos"})
          </span>
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current + 1)}
            disabled={page * size >= total}
          >
            Siguiente
          </Button>
        </nav>
      </>
    );
  }

  return (
    <div className="stack">
      <h1>Mis pedidos</h1>
      {content}
    </div>
  );
}
