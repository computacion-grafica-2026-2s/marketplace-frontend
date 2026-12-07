"use client";

import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { getStockReconciliation, listAdminJobs, listAdminQuotations } from "@/lib/api/admin";
import { useResource } from "@/lib/useResource";

export function AdminOverview() {
  const reviewQueue = useResource("admin:overview:review", (signal) =>
    listAdminQuotations({ page: 1, pageSize: 1, status: "REQUIRES_REVIEW" }, signal),
  );
  const deadJobs = useResource("admin:overview:dead-jobs", (signal) =>
    listAdminJobs({ page: 1, pageSize: 1, status: "DEAD" }, signal),
  );
  const reconciliation = useResource("admin:overview:reconciliation", (signal) =>
    getStockReconciliation(signal),
  );

  return (
    <div className="stack">
      <h1>Resumen de administración</h1>
      <div className="admin-grid">
        <Card title="Cotizaciones pendientes de revisión">
          {reviewQueue.status === "loading" ? (
            <Spinner label="Cargando cola de revisión" />
          ) : reviewQueue.status === "error" ? (
            <ErrorAlert error={reviewQueue.error} />
          ) : (
            <div className="stack-sm">
              <p className="num">
                <strong>{reviewQueue.data.total}</strong> en REQUIRES_REVIEW
              </p>
              <Link href="/admin/quotations?status=REQUIRES_REVIEW">Abrir cola de revisión</Link>
            </div>
          )}
        </Card>

        <Card title="Trabajos fallidos">
          {deadJobs.status === "loading" ? (
            <Spinner label="Cargando resumen de trabajos" />
          ) : deadJobs.status === "error" ? (
            <ErrorAlert error={deadJobs.error} />
          ) : (
            <div className="stack-sm">
              <p className="num">
                <strong>{deadJobs.data.total}</strong> trabajos en estado DEAD
              </p>
              <Link href="/admin/operations">Abrir monitor de trabajos</Link>
            </div>
          )}
        </Card>

        <Card title="Conciliación de inventario">
          {reconciliation.status === "loading" ? (
            <Spinner label="Verificando conciliación de inventario" />
          ) : reconciliation.status === "error" ? (
            <ErrorAlert error={reconciliation.error} />
          ) : reconciliation.data.ok ? (
            <Alert variant="success" title="Consistente">
              <p>Las cantidades reservadas coinciden con todas las reservas activas.</p>
            </Alert>
          ) : (
            <Alert variant="error" title="Discrepancias detectadas">
              <p>{reconciliation.data.discrepancies.length} material(es) desincronizado(s).</p>
              <p>
                <Link href="/admin/operations">Revisar reporte</Link>
              </p>
            </Alert>
          )}
        </Card>
      </div>
    </div>
  );
}
