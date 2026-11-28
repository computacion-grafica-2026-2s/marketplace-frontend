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
      setActionSuccess(`Recalculation queued for quotation ${recalcTarget}.`);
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
      <h1>Quotations review</h1>

      <div className="row-actions">
        <label className="field-label" htmlFor="quot-status-filter">
          Status filter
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
          <option value="">All statuses</option>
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
        <Alert variant="success" title="Recalculation queued">
          <p>{actionSuccess}</p>
        </Alert>
      ) : null}
      {actionError ? <ErrorAlert error={actionError} /> : null}
      {detailError ? <ErrorAlert error={detailError} /> : null}

      {quotations.status === "loading" ? (
        <Spinner label="Loading quotations" />
      ) : quotations.status === "error" ? (
        <ErrorAlert error={quotations.error} />
      ) : quotations.data.items.length === 0 ? (
        <div className="row-actions">
          <p className="muted">No quotations match this filter.</p>
          {page > 1 ? (
            <Button variant="secondary" onClick={() => setPage(1)}>
              Back to first page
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
                  <th>Product</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th>Price</th>
                  <th>Failure</th>
                  <th>Actions</th>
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
                          Inspect
                        </Button>
                        {item.status === "REQUIRES_REVIEW" ? (
                          <Button onClick={() => setRecalcTarget(item.id)}>Recalculate</Button>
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
              Previous
            </Button>
            <span>
              Page {quotations.data.page} ({quotations.data.total} quotations)
            </span>
            <Button
              variant="secondary"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * quotations.data.page_size >= quotations.data.total}
            >
              Next
            </Button>
          </div>
        </>
      )}

      {detail ? (
        <Card title={`Quotation detail — ${detail.id}`}>
          <div className="stack-sm">
            <p>
              Status: <strong>{detail.status}</strong> | Estimate:{" "}
              <strong>{detail.estimate_status ?? "—"}</strong> | Created:{" "}
              {formatDateTime(detail.created_at)}
            </p>
            {detail.failure_reason ? (
              <p>
                Failure reason: <span className="mono">{detail.failure_reason}</span>
              </p>
            ) : null}
            {detail.schedule ? (
              <p>
                Schedule total: <span className="num">{detail.schedule.total_days ?? "—"}</span>{" "}
                days (lower bound:{" "}
                <span className="num">{detail.schedule.known_lower_bound_days ?? "—"}</span>)
              </p>
            ) : null}
            {detail.jobs.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Job type</th>
                      <th>Status</th>
                      <th>Attempts</th>
                      <th>Last error</th>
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
        title="Recalculate quotation"
        message="This will enqueue a new calculation job using current master data. Continue?"
        confirmLabel="Recalculate"
        busy={busy}
        onConfirm={confirmRecalculate}
        onCancel={() => setRecalcTarget(null)}
      />
    </div>
  );
}
