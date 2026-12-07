"use client";

import { useRef, useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { StatusBadge } from "@/components/quotations/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { getAdminQuotation, listAdminQuotations, recalculateQuotation } from "@/lib/api/admin";
import type { AdminQuotationDetail } from "@/lib/api/types";
import { formatDateTime } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { useResource } from "@/lib/useResource";
import { ConfirmDialog } from "./ConfirmDialog";

export function QuotationsAdmin() {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState("REQUIRES_REVIEW");
  const [detail, setDetail] = useState<AdminQuotationDetail | null>(null);
  const [detailError, setDetailError] = useState<unknown>(null);
  const [recalcTarget, setRecalcTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const quotations = useResource(
    `admin:quotations:${page}:${statusFilter}:${reloadKey}`,
    (signal) =>
      listAdminQuotations({ page, pageSize: 15, status: statusFilter || undefined }, signal),
  );

  // Only the latest "Inspect" click may update the panel; a slower earlier response is ignored.
  const latestDetailId = useRef<string | null>(null);
  async function openDetail(id: string) {
    latestDetailId.current = id;
    setDetailError(null);
    try {
      const data = await getAdminQuotation(id);
      if (latestDetailId.current === id) setDetail(data);
    } catch (err) {
      if (latestDetailId.current !== id) return;
      setDetail(null);
      setDetailError(err);
    }
  }

  async function confirmRecalculate() {
    if (!recalcTarget) return;
    setBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await recalculateQuotation(recalcTarget);
      setActionSuccess(`Recálculo en cola para la cotización ${recalcTarget}.`);
      setRecalcTarget(null);
      setReloadKey((k) => k + 1);
      if (detail?.id === recalcTarget) await openDetail(recalcTarget);
    } catch (err) {
      setActionError(err);
      setRecalcTarget(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Revisión de cotizaciones</h1>

      <div className="row-actions">
        <label className="field-label" htmlFor="quot-status-filter">
          Filtrar por estado
        </label>
        <select
          id="quot-status-filter"
          className="input"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="REQUIRES_REVIEW">REQUIRES_REVIEW</option>
          <option value="">Todos los estados</option>
          <option value="PENDING">PENDING</option>
          <option value="CALCULATING">CALCULATING</option>
          <option value="GENERATING_CAD">GENERATING_CAD</option>
          <option value="GENERATING_PDF">GENERATING_PDF</option>
          <option value="SENDING_EMAIL">SENDING_EMAIL</option>
          <option value="SENT">SENT</option>
          <option value="ACCEPTED">ACCEPTED</option>
          <option value="FAILED">FAILED</option>
          <option value="EXPIRED">EXPIRED</option>
        </select>
      </div>

      {actionSuccess ? (
        <Alert variant="success" title="Recálculo en cola">
          <p>{actionSuccess}</p>
        </Alert>
      ) : null}
      {actionError ? <ErrorAlert error={actionError} /> : null}
      {detailError ? <ErrorAlert error={detailError} /> : null}

      {quotations.status === "loading" ? (
        <Spinner label="Cargando cotizaciones" />
      ) : quotations.status === "error" ? (
        <ErrorAlert error={quotations.error} />
      ) : quotations.data.items.length === 0 ? (
        <div className="row-actions">
          <p className="muted">Ninguna cotización coincide con este filtro.</p>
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
                  <th>ID</th>
                  <th>Producto</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th>Precio</th>
                  <th>Falla</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {quotations.data.items.map((item) => (
                  <tr key={item.id}>
                    <td className="mono">{item.id.slice(0, 8)}</td>
                    <td>{item.product_code ?? "—"}</td>
                    <td>{item.user_email ?? "—"}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="num">
                      {item.total_price
                        ? formatMoney(item.total_price.amount, item.total_price.currency)
                        : "—"}
                    </td>
                    <td className="mono">{item.failure_reason ?? "—"}</td>
                    <td>
                      <div className="row-actions">
                        <Button variant="secondary" onClick={() => openDetail(item.id)}>
                          Inspeccionar
                        </Button>
                        {item.status === "REQUIRES_REVIEW" ? (
                          <Button onClick={() => setRecalcTarget(item.id)}>Recalcular</Button>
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
              Página {quotations.data.page} ({quotations.data.total} cotizaciones)
            </span>
            <Button
              variant="secondary"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * quotations.data.page_size >= quotations.data.total}
            >
              Siguiente
            </Button>
          </div>
        </>
      )}

      {detail ? (
        <Card title={`Detalle de la cotización — ${detail.id}`}>
          <div className="stack-sm">
            <p>
              Estado: <strong>{detail.status}</strong> | Estimación:{" "}
              <strong>{detail.estimate_status ?? "—"}</strong> | Creada:{" "}
              {formatDateTime(detail.created_at)}
            </p>
            {detail.failure_reason ? (
              <p>
                Motivo de la falla: <span className="mono">{detail.failure_reason}</span>
              </p>
            ) : null}
            {detail.schedule ? (
              <p>
                Plazo total: <span className="num">{detail.schedule.total_days ?? "—"}</span> días
                (límite inferior:{" "}
                <span className="num">{detail.schedule.known_lower_bound_days ?? "—"}</span>)
              </p>
            ) : null}
            {detail.jobs.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Tipo de trabajo</th>
                      <th>Estado</th>
                      <th>Intentos</th>
                      <th>Último error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.jobs.map((job) => (
                      <tr key={job.id}>
                        <td className="mono">{job.job_type}</td>
                        <td>{job.status}</td>
                        <td className="num">{job.attempts}</td>
                        <td className="mono">{job.last_error ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      <ConfirmDialog
        open={recalcTarget !== null}
        title="Recalcular cotización"
        message="¿Seguro que quieres encolar un nuevo trabajo de cálculo con los datos maestros actuales?"
        confirmLabel="Recalcular"
        busy={busy}
        onConfirm={confirmRecalculate}
        onCancel={() => setRecalcTarget(null)}
      />
    </div>
  );
}
