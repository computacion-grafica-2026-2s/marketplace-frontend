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
      <h1>Jobs, reconciliation &amp; audit log</h1>

      <Card title="Stock reconciliation report">
        {reconciliation.status === "loading" ? (
          <Spinner label="Running stock reconciliation" />
        ) : reconciliation.status === "error" ? (
          <ErrorAlert error={reconciliation.error} />
        ) : (
          <div className="stack-sm">
            <div className="row-actions">
              <p className="muted">Checked at {formatDateTime(reconciliation.data.checked_at)}</p>
              <Button variant="secondary" onClick={reconciliation.reload}>
                Run check again
              </Button>
            </div>
            {reconciliation.data.ok ? (
              <Alert variant="success" title="All materials consistent">
                <p>
                  Every material&apos;s reserved quantity equals the sum of active reservations.
                </p>
              </Alert>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th>Reserved</th>
                      <th>Active sum</th>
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

      <Card title="Job monitor">
        <div className="stack">
          <div className="row-actions">
            <label className="field-label" htmlFor="job-status-filter">
              Job status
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
              <option value="">All</option>
              <option value="PENDING">PENDING</option>
              <option value="PROCESSING">PROCESSING</option>
              <option value="SUCCEEDED">SUCCEEDED</option>
              <option value="FAILED">FAILED</option>
              <option value="DEAD">DEAD</option>
            </select>
          </div>
          {retryError ? <ErrorAlert error={retryError} /> : null}
          {jobs.status === "loading" ? (
            <Spinner label="Loading jobs" />
          ) : jobs.status === "error" ? (
            <ErrorAlert error={jobs.error} />
          ) : jobs.data.items.length === 0 ? (
            <div className="row-actions">
              <p className="muted">No jobs found.</p>
              {jobPage > 1 ? (
                <Button variant="secondary" onClick={() => setJobPage(1)}>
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
                      <th>Type</th>
                      <th>Worker</th>
                      <th>Status</th>
                      <th>Attempts</th>
                      <th>Last error</th>
                      <th>Updated</th>
                      <th>Action</th>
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
                              Retry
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
                  Previous
                </Button>
                <span>
                  Page {jobs.data.page} ({jobs.data.total} jobs)
                </span>
                <Button
                  variant="secondary"
                  onClick={() => setJobPage((p) => p + 1)}
                  disabled={jobPage * jobs.data.page_size >= jobs.data.total}
                >
                  Next
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>

      <Card title="Admin audit log">
        {audit.status === "loading" ? (
          <Spinner label="Loading audit log" />
        ) : audit.status === "error" ? (
          <ErrorAlert error={audit.error} />
        ) : audit.data.items.length === 0 ? (
          <p className="muted">No audit entries recorded yet.</p>
        ) : (
          <div className="stack">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Entity ID</th>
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
                Previous
              </Button>
              <span>
                Page {audit.data.page} ({audit.data.total} entries)
              </span>
              <Button
                variant="secondary"
                onClick={() => setAuditPage((p) => p + 1)}
                disabled={auditPage * audit.data.page_size >= audit.data.total}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={retryId !== null}
        title="Retry job"
        message="Reset this job to PENDING with attempts set to 0?"
        confirmLabel="Retry job"
        busy={retryBusy}
        onConfirm={confirmRetry}
        onCancel={() => setRetryId(null)}
      />
    </div>
  );
}
