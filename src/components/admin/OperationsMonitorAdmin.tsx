"use client";

import { useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import {
  getStockReconciliation,
  listAdminJobs,
  listAuditLog,
  retryAdminJob,
} from "@/lib/api/admin";
import { formatDateTime } from "@/lib/datetime";
import { useResource } from "@/lib/useResource";
import { ConfirmDialog } from "./ConfirmDialog";

export function OperationsMonitorAdmin() {
  const [jobPage, setJobPage] = useState(1);
  const [jobReloadKey, setJobReloadKey] = useState(0);
  const [jobStatus, setJobStatus] = useState("");
  const [auditPage, setAuditPage] = useState(1);
  const [retryId, setRetryId] = useState<string | null>(null);
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState<unknown>(null);

  const jobs = useResource(`admin:jobs:${jobPage}:${jobStatus}:${jobReloadKey}`, (signal) =>
    listAdminJobs({ page: jobPage, pageSize: 15, status: jobStatus || undefined }, signal),
  );
  const reconciliation = useResource("admin:reconciliation", (signal) =>
    getStockReconciliation(signal),
  );
  // A retry writes an audit entry, so the audit log reloads together with the jobs.
  const audit = useResource(`admin:audit:${auditPage}:${jobReloadKey}`, (signal) =>
    listAuditLog({ page: auditPage, pageSize: 15 }, signal),
  );

  async function confirmRetry() {
    if (!retryId) return;
    setRetryBusy(true);
    setRetryError(null);
    try {
      await retryAdminJob(retryId);
      setRetryId(null);
      setJobReloadKey((k) => k + 1);
    } catch (err) {
      setRetryError(err);
      setRetryId(null);
    } finally {
      setRetryBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Trabajos, conciliación y registro de auditoría</h1>

      <Card title="Reporte de conciliación de inventario">
        {reconciliation.status === "loading" ? (
          <Spinner label="Ejecutando conciliación de inventario" />
        ) : reconciliation.status === "error" ? (
          <ErrorAlert error={reconciliation.error} />
        ) : (
          <div className="stack-sm">
            <div className="row-actions">
              <p className="muted">
                Verificado el {formatDateTime(reconciliation.data.checked_at)}
              </p>
              <Button variant="secondary" onClick={reconciliation.reload}>
                Verificar de nuevo
              </Button>
            </div>
            {reconciliation.data.ok ? (
              <Alert variant="success" title="Todos los materiales son consistentes">
                <p>
                  La cantidad reservada de cada material es igual a la suma de las reservas activas.
                </p>
              </Alert>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th>Reservado</th>
                      <th>Suma activa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reconciliation.data.discrepancies.map((d) => (
                      <tr key={d.material_id}>
                        <td className="mono">{d.code}</td>
                        <td className="num">{d.reserved_quantity}</td>
                        <td className="num">{d.active_reservations_quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card title="Monitor de trabajos">
        <div className="stack">
          <div className="row-actions">
            <label className="field-label" htmlFor="job-status-filter">
              Estado del trabajo
            </label>
            <select
              id="job-status-filter"
              className="input"
              value={jobStatus}
              onChange={(e) => {
                setJobStatus(e.target.value);
                setJobPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="PENDING">PENDING</option>
              <option value="PROCESSING">PROCESSING</option>
              <option value="SUCCEEDED">SUCCEEDED</option>
              <option value="FAILED">FAILED</option>
              <option value="DEAD">DEAD</option>
            </select>
          </div>
          {retryError ? <ErrorAlert error={retryError} /> : null}
          {jobs.status === "loading" ? (
            <Spinner label="Cargando trabajos" />
          ) : jobs.status === "error" ? (
            <ErrorAlert error={jobs.error} />
          ) : jobs.data.items.length === 0 ? (
            <div className="row-actions">
              <p className="muted">No se encontraron trabajos.</p>
              {jobPage > 1 ? (
                <Button variant="secondary" onClick={() => setJobPage(1)}>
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
                      <th>Tipo</th>
                      <th>Procesador</th>
                      <th>Estado</th>
                      <th>Intentos</th>
                      <th>Último error</th>
                      <th>Actualizado</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.data.items.map((job) => (
                      <tr key={job.id}>
                        <td className="mono">{job.type}</td>
                        <td>{job.worker_type}</td>
                        <td>{job.status}</td>
                        <td className="num">
                          {job.attempts}/{job.max_attempts}
                        </td>
                        <td className="mono">{job.last_error ?? "—"}</td>
                        <td>{formatDateTime(job.updated_at)}</td>
                        <td>
                          {job.status === "DEAD" || job.status === "FAILED" ? (
                            <Button variant="secondary" onClick={() => setRetryId(job.id)}>
                              Reintentar
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pagination">
                <Button
                  variant="secondary"
                  onClick={() => setJobPage((p) => p - 1)}
                  disabled={jobPage <= 1}
                >
                  Anterior
                </Button>
                <span>
                  Página {jobs.data.page} ({jobs.data.total} trabajos)
                </span>
                <Button
                  variant="secondary"
                  onClick={() => setJobPage((p) => p + 1)}
                  disabled={jobPage * jobs.data.page_size >= jobs.data.total}
                >
                  Siguiente
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>

      <Card title="Registro de auditoría de administración">
        {audit.status === "loading" ? (
          <Spinner label="Cargando registro de auditoría" />
        ) : audit.status === "error" ? (
          <ErrorAlert error={audit.error} />
        ) : audit.data.items.length === 0 ? (
          <p className="muted">Aún no hay entradas de auditoría registradas.</p>
        ) : (
          <div className="stack">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Cuándo</th>
                    <th>Acción</th>
                    <th>Entidad</th>
                    <th>ID de entidad</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data.items.map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatDateTime(entry.created_at)}</td>
                      <td className="mono">{entry.action}</td>
                      <td>{entry.entity_type}</td>
                      <td className="mono">{entry.entity_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <Button
                variant="secondary"
                onClick={() => setAuditPage((p) => p - 1)}
                disabled={auditPage <= 1}
              >
                Anterior
              </Button>
              <span>
                Página {audit.data.page} ({audit.data.total} entradas)
              </span>
              <Button
                variant="secondary"
                onClick={() => setAuditPage((p) => p + 1)}
                disabled={auditPage * audit.data.page_size >= audit.data.total}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={retryId !== null}
        title="Reintentar trabajo"
        message="¿Seguro que quieres reencolar este trabajo como PENDING con los intentos en 0?"
        confirmLabel="Reencolar trabajo"
        busy={retryBusy}
        onConfirm={confirmRetry}
        onCancel={() => setRetryId(null)}
      />
    </div>
  );
}
