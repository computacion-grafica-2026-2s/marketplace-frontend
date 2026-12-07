"use client";

import { useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { OrderStatusBadge } from "@/components/orders/OrderStatusBadge";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { listAdminOrders, updateOrderStatus } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { useResource } from "@/lib/useResource";
import { ConfirmDialog } from "./ConfirmDialog";

type NextStatus = "IN_PRODUCTION" | "COMPLETED" | "CANCELLED";

export function OrdersAdmin() {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingAction, setPendingAction] = useState<{
    orderId: string;
    status: NextStatus;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const orders = useResource(`admin:orders:${page}:${reloadKey}`, (signal) =>
    listAdminOrders({ page, pageSize: 15 }, signal),
  );

  async function applyStatus(orderId: string, status: NextStatus) {
    setBusy(true);
    setError(null);
    try {
      await updateOrderStatus(orderId, { status });
      setPendingAction(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err);
      setPendingAction(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Resumen de pedidos</h1>
      {error ? <ErrorAlert error={error} /> : null}

      {orders.status === "loading" ? (
        <Spinner label="Cargando pedidos" />
      ) : orders.status === "error" ? (
        <ErrorAlert error={orders.error} />
      ) : orders.data.items.length === 0 ? (
        <div className="row-actions">
          <p className="muted">No se encontraron pedidos.</p>
          {page > 1 ? (
            <Button variant="secondary" onClick={() => setPage(1)}>
              Volver a la primera página
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Producto</th>
                  <th>Cliente</th>
                  <th>Confirmado</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {orders.data.items.map((order) => (
                  <tr key={order.id}>
                    <td className="mono">{order.id.slice(0, 8)}</td>
                    <td>{order.product_name ?? "—"}</td>
                    <td>{order.user_email ?? "—"}</td>
                    <td>{formatDateTime(order.confirmed_at)}</td>
                    <td className="num">
                      {order.total_price
                        ? formatMoney(order.total_price.amount, order.total_price.currency)
                        : "—"}
                    </td>
                    <td>
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td>
                      <div className="row-actions">
                        {order.status === "CONFIRMED" ? (
                          <Button
                            variant="secondary"
                            onClick={() => applyStatus(order.id, "IN_PRODUCTION")}
                            disabled={busy}
                          >
                            Iniciar producción
                          </Button>
                        ) : null}
                        {order.status === "IN_PRODUCTION" ? (
                          <Button
                            onClick={() =>
                              setPendingAction({ orderId: order.id, status: "COMPLETED" })
                            }
                          >
                            Completar
                          </Button>
                        ) : null}
                        {order.status === "CONFIRMED" || order.status === "IN_PRODUCTION" ? (
                          <Button
                            variant="ghost"
                            onClick={() =>
                              setPendingAction({ orderId: order.id, status: "CANCELLED" })
                            }
                          >
                            Cancelar
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <Button variant="secondary" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
              Anterior
            </Button>
            <span>
              Página {orders.data.page} ({orders.data.total} pedidos)
            </span>
            <Button
              variant="secondary"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * orders.data.page_size >= orders.data.total}
            >
              Siguiente
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={pendingAction !== null}
        title={
          pendingAction?.status === "CANCELLED"
            ? "Cancelar pedido"
            : "Marcar pedido como completado"
        }
        message={
          pendingAction?.status === "CANCELLED"
            ? "Cancelar este pedido liberará todas las reservas activas de material. Esta acción no se puede deshacer."
            : "Completar este pedido consumirá de forma permanente el inventario reservado. Esta acción no se puede deshacer."
        }
        confirmLabel={
          pendingAction?.status === "CANCELLED" ? "Cancelar pedido" : "Completar pedido"
        }
        cancelLabel={pendingAction?.status === "CANCELLED" ? "Conservar pedido" : "Cancelar"}
        busy={busy}
        onConfirm={() =>
          pendingAction ? applyStatus(pendingAction.orderId, pendingAction.status) : undefined
        }
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
