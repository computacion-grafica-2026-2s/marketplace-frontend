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
      <h1>Admin overview</h1>
      <div className="admin-grid">
        <Card title="Quotations needing review">
          {reviewQueue.status === "loading" ? (
            <Spinner label="Loading review queue" />
          ) : reviewQueue.status === "error" ? (
            <ErrorAlert error={reviewQueue.error} />
          ) : (
            <div className="stack-sm">
              <p className="num">
                <strong>{reviewQueue.data.total}</strong> in REQUIRES_REVIEW
              </p>
              <Link href="/admin/quotations?status=REQUIRES_REVIEW">Open review queue</Link>
            </div>
          )}
        </Card>

        <Card title="Dead jobs">
          {deadJobs.status === "loading" ? (
            <Spinner label="Loading job summary" />
          ) : deadJobs.status === "error" ? (
            <ErrorAlert error={deadJobs.error} />
          ) : (
            <div className="stack-sm">
              <p className="num">
                <strong>{deadJobs.data.total}</strong> DEAD jobs
              </p>
              <Link href="/admin/operations">Open job monitor</Link>
            </div>
          )}
        </Card>

        <Card title="Stock reconciliation">
          {reconciliation.status === "loading" ? (
            <Spinner label="Checking stock reconciliation" />
          ) : reconciliation.status === "error" ? (
            <ErrorAlert error={reconciliation.error} />
          ) : reconciliation.data.ok ? (
            <Alert variant="success" title="Consistent">
              <p>Reserved quantities match all active reservations.</p>
            </Alert>
          ) : (
            <Alert variant="error" title="Discrepancies detected">
              <p>{reconciliation.data.discrepancies.length} material(s) out of sync.</p>
              <p>
                <Link href="/admin/operations">Inspect report</Link>
              </p>
            </Alert>
          )}
        </Card>
      </div>
    </div>
  );
}
