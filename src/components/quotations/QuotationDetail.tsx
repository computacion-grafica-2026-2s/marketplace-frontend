"use client";
import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { isApiError } from "@/lib/api/errors";
import { listProductParameters } from "@/lib/api/catalog";
import { getQuotation } from "@/lib/api/quotations";
import type { ProductParameter, Quotation } from "@/lib/api/types";
import { countdownUntil, formatDateOnly, formatDateTimeWithZone, useNow } from "@/lib/datetime";
import { formatDecimal, formatMoney } from "@/lib/money";
import { describeConfiguration, type ConfigurationRow } from "@/lib/quotations/configuration";
import { isTerminalStatus } from "@/lib/quotations/status";
import { useResource } from "@/lib/useResource";
import { StatusBadge } from "./StatusBadge";
const STAGES = [
  ["procurement", "Procurement"],
  ["fabrication", "Fabrication"],
  ["assembly", "Assembly"],
  ["packaging", "Packaging"],
  ["transportation", "Transportation"],
] as const;
/** "1" is the only value that takes the singular. The value is compared as text, not as a number. */
function workingDays(value: string): string {
  return `${formatDecimal(value)} working ${value === "1" ? "day" : "days"}`;
}
export function Expiration({ quotation }: { quotation: Quotation }) {
  const now = useNow();
  const accepted = quotation.status === "ACCEPTED";
  const countdown = countdownUntil(quotation.expires_at, now);
  const expired = !accepted && (quotation.status === "EXPIRED" || countdown.expired);
  return (
    <Card title="Validity">
      <dl className="definition-list">
        <dt>{expired ? "Expired on" : "Expires on"}</dt>
        <dd>{formatDateTimeWithZone(quotation.expires_at)}</dd>
        <dt>Status</dt>
        <dd>
          {expired ? (
            <span className="badge badge-neutral">
              <span aria-hidden="true">–</span> Expired
            </span>
          ) : accepted ? (
            "Accepted"
          ) : countdown.text ? (
            <span>Expires in {countdown.text}</span>
          ) : (
            "Valid"
          )}
        </dd>
      </dl>
    </Card>
  );
}
export function Estimate({ quotation }: { quotation: Quotation }) {
  const durations = quotation.stage_durations;
  const date = quotation.estimated_delivery_date;
  return (
    <Card title="Delivery estimate">
      {date ? (
        <p className="estimate-date">
          Estimated delivery: <strong>{formatDateOnly(date)}</strong>
        </p>
      ) : quotation.estimate_status === "PENDING" ? (
        <p className="muted">The estimate is not ready yet.</p>
      ) : (
        <p>
          <strong>Estimate unavailable</strong>
        </p>
      )}
      {durations ? (
        <dl className="definition-list" aria-label="Working days per stage">
          {STAGES.map(([key, label]) => (
            <div className="definition-row" key={key}>
              <dt>{label}</dt>
              <dd>{workingDays(durations[key])}</dd>
            </div>
          ))}
          <div className="definition-row definition-total">
            <dt>Total</dt>
            <dd>{workingDays(durations.total)}</dd>
          </div>
        </dl>
      ) : null}
      {quotation.estimate_disclaimer ? (
        <p className="muted disclaimer">{quotation.estimate_disclaimer}</p>
      ) : null}
    </Card>
  );
}
export function Price({ quotation }: { quotation: Quotation }) {
  const total = quotation.total_price;
  return (
    <Card title="Price">
      {total ? (
        <>
          <p className="total-price">
            <span className="sr-only">Total price: </span>
            {formatMoney(total.amount, total.currency)}
          </p>
          {quotation.price_breakdown.length > 0 ? (
            <table className="breakdown">
              <caption className="sr-only">Price breakdown</caption>
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col" className="amount">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {quotation.price_breakdown.map((line, index) => (
                  <tr key={`${line.label}-${index}`}>
                    <th scope="row">{line.label}</th>
                    <td className="amount">{formatMoney(line.amount, total.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </>
      ) : (
        <p className="muted">The price is not available yet.</p>
      )}
    </Card>
  );
}
export function ConfigurationCard({ rows }: { rows: ConfigurationRow[] }) {
  return (
    <Card title="Configuration">
      {rows.length > 0 ? (
        <dl className="definition-list">
          {rows.map((row) => (
            <div className="definition-row" key={row.name}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted">No configuration values.</p>
      )}
    </Card>
  );
}
function Body({
  quotation,
  definitions,
}: {
  quotation: Quotation;
  definitions: ProductParameter[] | null;
}) {
  const rows = describeConfiguration(quotation.configuration ?? {}, definitions);
  return (
    <div className="stack">
      <p>
        <Link href="/quotations">&larr; My quotations</Link>
      </p>
      <div className="detail-header">
        <h1>{quotation.product?.name ?? "Quotation"}</h1>
        <StatusBadge status={quotation.status} />
      </div>
      {!isTerminalStatus(quotation.status) ? (
        <Alert variant="info" title="We are still preparing this quotation">
          <p>
            <Link href={`/quotations/${encodeURIComponent(quotation.id)}/progress`}>
              See the progress
            </Link>
          </p>
        </Alert>
      ) : null}
      {quotation.status === "REQUIRES_REVIEW" ? (
        <Alert variant="info" title="We are reviewing your request">
          This quotation needs a manual review before it can be sent.
        </Alert>
      ) : null}
      {quotation.status === "FAILED" ? (
        <Alert variant="error" title="We could not prepare this quotation">
          Please request a new quotation from the product page.
        </Alert>
      ) : null}
      <ConfigurationCard rows={rows} />
      <Price quotation={quotation} />
      <Estimate quotation={quotation} />
      <Expiration quotation={quotation} />
      {quotation.order_id ? (
        <p>
          <Link href={`/orders/${encodeURIComponent(quotation.order_id)}`}>View your order</Link>
        </p>
      ) : null}
    </div>
  );
}
/** Quotation detail. Every number and date is displayed as returned by the API. */
export function QuotationDetail({ id }: { id: string }) {
  const state = useResource(id, async (signal) => {
    const quotation = await getQuotation(id, signal);
    let definitions: ProductParameter[] | null = null;
    if (quotation.product?.id) {
      try {
        definitions = await listProductParameters(quotation.product.id, signal);
      } catch {
        // Display names are optional: fall back to the raw parameter names.
      }
    }
    return { quotation, definitions };
  });
  if (state.status === "loading") return <Spinner label="Loading quotation" />;
  if (state.status === "error") {
    const notFound = isApiError(state.error) && state.error.status === 404;
    return (
      <div className="stack">
        {notFound ? (
          <Alert variant="error" title="Quotation not found">
            This quotation does not exist or is not yours.
          </Alert>
        ) : (
          <>
            <ErrorAlert error={state.error} />
            <div>
              <Button variant="secondary" onClick={state.reload}>
                Try again
              </Button>
            </div>
          </>
        )}
        <p>
          <Link href="/quotations">My quotations</Link>
        </p>
      </div>
    );
  }
  return <Body quotation={state.data.quotation} definitions={state.data.definitions} />;
}
