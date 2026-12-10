"use client";
import Link from "next/link";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { QuotationModel } from "@/components/viewer3d/QuotationModel";
import { isApiError } from "@/lib/api/errors";
import { listProductParameters } from "@/lib/api/catalog";
import { getQuotation } from "@/lib/api/quotations";
import type { ProductParameter, Quotation } from "@/lib/api/types";
import { countdownUntil, formatDateOnly, formatDateTimeWithZone, useNow } from "@/lib/datetime";
import { formatDecimal, formatMoney } from "@/lib/money";
import { describeConfiguration, type ConfigurationRow } from "@/lib/quotations/configuration";
import { estimateDisclaimerText, priceLineLabel } from "@/lib/quotations/snapshotText";
import { isTerminalStatus } from "@/lib/quotations/status";
import { useResource } from "@/lib/useResource";
import { ConfirmQuotation } from "./ConfirmQuotation";
import { StatusBadge } from "./StatusBadge";
const STAGES = [
  ["procurement", "Abastecimiento"],
  ["fabrication", "Fabricación"],
  ["assembly", "Ensamble"],
  ["packaging", "Empaque"],
  ["transportation", "Transporte"],
] as const;
/** "1" is the only value that takes the singular. The value is compared as text, not as a number. */
function workingDays(value: string): string {
  return `${formatDecimal(value)} ${value === "1" ? "día hábil" : "días hábiles"}`;
}
export function Expiration({ quotation }: { quotation: Quotation }) {
  const now = useNow();
  const accepted = quotation.status === "ACCEPTED";
  const countdown = countdownUntil(quotation.expires_at, now);
  const expired = !accepted && (quotation.status === "EXPIRED" || countdown.expired);
  return (
    <Card title="Vigencia">
      <dl className="definition-list">
        <dt>{expired ? "Venció el" : "Vence el"}</dt>
        <dd>{formatDateTimeWithZone(quotation.expires_at)}</dd>
        <dt>Estado</dt>
        <dd>
          {expired ? (
            <span className="badge badge-neutral">
              <span aria-hidden="true">–</span> Vencida
            </span>
          ) : accepted ? (
            "Aceptada"
          ) : countdown.text ? (
            <span>Vence en {countdown.text}</span>
          ) : (
            "Vigente"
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
    <Card title="Estimación de entrega">
      {date ? (
        <p className="estimate-date">
          Entrega estimada: <strong>{formatDateOnly(date)}</strong>
        </p>
      ) : quotation.estimate_status === "PENDING" ? (
        <p className="muted">La estimación aún no está lista.</p>
      ) : (
        <p>
          <strong>Estimación no disponible</strong>
        </p>
      )}
      {durations ? (
        <dl className="definition-list" aria-label="Días hábiles por etapa">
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
        <p className="muted disclaimer">{estimateDisclaimerText(quotation.estimate_disclaimer)}</p>
      ) : null}
    </Card>
  );
}
export function Price({ quotation }: { quotation: Quotation }) {
  const total = quotation.total_price;
  return (
    <Card title="Precio">
      {total ? (
        <>
          <p className="total-price">
            <span className="sr-only">Precio total: </span>
            {formatMoney(total.amount, total.currency)}
          </p>
          {quotation.price_breakdown.length > 0 ? (
            <table className="breakdown">
              <caption className="sr-only">Desglose del precio</caption>
              <thead>
                <tr>
                  <th scope="col">Concepto</th>
                  <th scope="col" className="amount">
                    Monto
                  </th>
                </tr>
              </thead>
              <tbody>
                {quotation.price_breakdown.map((line, index) => (
                  <tr key={`${line.label}-${index}`}>
                    <th scope="row">{priceLineLabel(line)}</th>
                    <td className="amount">{formatMoney(line.amount, total.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </>
      ) : (
        <p className="muted">El precio aún no está disponible.</p>
      )}
    </Card>
  );
}
export function ConfigurationCard({ rows }: { rows: ConfigurationRow[] }) {
  return (
    <Card title="Configuración">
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
        <p className="muted">Sin valores de configuración.</p>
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
        <Link href="/quotations">&larr; Mis cotizaciones</Link>
      </p>
      <div className="detail-header">
        <h1>{quotation.product?.name ?? "Cotización"}</h1>
        <StatusBadge status={quotation.status} />
      </div>
      {!isTerminalStatus(quotation.status) ? (
        <Alert variant="info" title="Aún estamos preparando esta cotización">
          <p>
            <Link href={`/quotations/${encodeURIComponent(quotation.id)}/progress`}>
              Ver el progreso
            </Link>
          </p>
        </Alert>
      ) : null}
      {quotation.status === "REQUIRES_REVIEW" ? (
        <Alert variant="info" title="Estamos revisando tu solicitud">
          Esta cotización necesita una revisión manual antes de poder enviarse.
        </Alert>
      ) : null}
      {quotation.status === "FAILED" ? (
        <Alert variant="error" title="No pudimos preparar esta cotización">
          Pide una nueva cotización desde la página del producto.
        </Alert>
      ) : null}
      <QuotationModel
        productId={quotation.product?.id}
        configuration={quotation.configuration}
        title={quotation.product?.name ?? "Cotización"}
      />
      <ConfigurationCard rows={rows} />
      <Price quotation={quotation} />
      <Estimate quotation={quotation} />
      <Expiration quotation={quotation} />
      {["SENT", "ACCEPTED", "EXPIRED"].includes(quotation.status) ? (
        <ConfirmQuotation quotation={quotation} />
      ) : null}
      {quotation.order_id ? (
        <p>
          <Link href={`/orders/${encodeURIComponent(quotation.order_id)}`}>Ver tu pedido</Link>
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
  if (state.status === "loading") return <Spinner label="Cargando cotización" />;
  if (state.status === "error") {
    const notFound = isApiError(state.error) && state.error.status === 404;
    return (
      <div className="stack">
        {notFound ? (
          <Alert variant="error" title="Cotización no encontrada">
            Esta cotización no existe o no es tuya.
          </Alert>
        ) : (
          <>
            <ErrorAlert error={state.error} />
            <div>
              <Button variant="secondary" onClick={state.reload}>
                Reintentar
              </Button>
            </div>
          </>
        )}
        <p>
          <Link href="/quotations">Mis cotizaciones</Link>
        </p>
      </div>
    );
  }
  return <Body quotation={state.data.quotation} definitions={state.data.definitions} />;
}
