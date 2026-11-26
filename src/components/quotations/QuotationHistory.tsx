"use client";
import Link from "next/link";
import { useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { listQuotations } from "@/lib/api/quotations";
import { formatDateTime } from "@/lib/datetime";
import { formatMoney } from "@/lib/money";
import { useResource } from "@/lib/useResource";
import { StatusBadge } from "./StatusBadge";
export const HISTORY_PAGE_SIZE = 10;
/** The user's quotations, newest first (the API sorts), one page at a time. */
export function QuotationHistory({ pageSize = HISTORY_PAGE_SIZE }: { pageSize?: number }) {
  const [page, setPage] = useState(1);
  const state = useResource(`history:${page}:${pageSize}`, (signal) =>
    listQuotations({ page, pageSize }, signal),
  );
  let content;
  if (state.status === "loading") {
    content = <Spinner label="Loading quotations" />;
  } else if (state.status === "error") {
    content = (
      <div className="stack">
        <ErrorAlert error={state.error} />
        <div>
          <Button variant="secondary" onClick={state.reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else if (state.data.total === 0 || state.data.items.length === 0) {
    content =
      state.data.total > 0 ? (
        <div className="stack-sm">
          <p>There are no quotations on this page.</p>
          <div>
            <Button variant="secondary" onClick={() => setPage(1)}>
              Go to the first page
            </Button>
          </div>
        </div>
      ) : (
        <div className="stack-sm">
          <p>You have not requested any quotation yet.</p>
          <p>
            <Link href="/">Browse products</Link>
          </p>
        </div>
      );
  } else {
    const { items, total, page_size: size } = state.data;
    const hasPrevious = page > 1;
    const hasNext = page * size < total;
    content = (
      <>
        <ul className="quotation-list" aria-label="Quotations">
          {items.map((quotation) => (
            <li key={quotation.id} className="quotation-row">
              <div className="stack-sm">
                <Link
                  href={`/quotations/${encodeURIComponent(quotation.id)}`}
                  className="quotation-link"
                >
                  {quotation.product?.name ?? "Quotation"}
                </Link>
                <span className="muted">Requested {formatDateTime(quotation.created_at)}</span>
              </div>
              <div className="quotation-meta">
                {quotation.total_price ? (
                  <span className="quotation-price">
                    {formatMoney(quotation.total_price.amount, quotation.total_price.currency)}
                  </span>
                ) : null}
                <StatusBadge status={quotation.status} />
              </div>
            </li>
          ))}
        </ul>
        <nav className="pagination" aria-label="Pagination">
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current - 1)}
            disabled={!hasPrevious}
          >
            Previous
          </Button>
          <span aria-live="polite">
            Page {state.data.page} ({total} {total === 1 ? "quotation" : "quotations"})
          </span>
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current + 1)}
            disabled={!hasNext}
          >
            Next
          </Button>
        </nav>
      </>
    );
  }
  return (
    <div className="stack">
      <h1>My quotations</h1>
      {content}
    </div>
  );
}
