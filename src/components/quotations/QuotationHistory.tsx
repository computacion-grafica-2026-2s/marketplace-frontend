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
    content = <Spinner label="Cargando cotizaciones" />;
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
          <p>No hay cotizaciones en esta página.</p>
          <div>
            <Button variant="secondary" onClick={() => setPage(1)}>
              Ir a la primera página
            </Button>
          </div>
        </div>
      ) : (
        <div className="stack-sm">
          <p>Aún no has pedido ninguna cotización.</p>
          <p>
            <Link href="/">Ver productos</Link>
          </p>
        </div>
      );
  } else {
    const { items, total, page_size: size } = state.data;
    const hasPrevious = page > 1;
    const hasNext = page * size < total;
    content = (
      <>
        <ul className="quotation-list" aria-label="Cotizaciones">
          {items.map((quotation) => (
            <li key={quotation.id} className="quotation-row">
              <div className="stack-sm">
                <Link
                  href={`/quotations/${encodeURIComponent(quotation.id)}`}
                  className="quotation-link"
                >
                  {quotation.product?.name ?? "Cotización"}
                </Link>
                <span className="muted">Solicitada el {formatDateTime(quotation.created_at)}</span>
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
        <nav className="pagination" aria-label="Paginación">
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current - 1)}
            disabled={!hasPrevious}
          >
            Anterior
          </Button>
          <span aria-live="polite">
            Página {state.data.page} ({total} {total === 1 ? "cotización" : "cotizaciones"})
          </span>
          <Button
            variant="secondary"
            onClick={() => setPage((current) => current + 1)}
            disabled={!hasNext}
          >
            Siguiente
          </Button>
        </nav>
      </>
    );
  }
  return (
    <div className="stack">
      <h1>Mis cotizaciones</h1>
      {content}
    </div>
  );
}
