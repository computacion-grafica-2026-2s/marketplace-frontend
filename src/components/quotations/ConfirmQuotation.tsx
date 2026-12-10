"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { confirmQuotation } from "@/lib/api/quotations";
import { isApiError } from "@/lib/api/errors";
import type { Quotation } from "@/lib/api/types";
import { loginUrlFor } from "@/lib/auth/redirect";
import { OUTCOMES, outcomeForError } from "@/lib/confirmation/outcomes";
import type { OutcomeKey } from "@/lib/confirmation/outcomes";
import { countdownUntil, formatDateOnly, formatDateTimeWithZone, useNow } from "@/lib/datetime";
import { formatDecimal, formatMoney } from "@/lib/money";

interface Failure {
  outcome: OutcomeKey;
  retryAfterSeconds?: number;
}

/** The API answers 404 for an unknown quotation and for somebody else's: there is no link here. */
const NOT_FOUND_COPY = {
  title: "No encontramos esta cotización",
  body: "Esta cotización no existe o no es tuya.",
};

function FailureNotice({
  failure,
  productId,
  loginHref,
  onRetry,
}: {
  failure: Failure;
  productId?: string | null;
  loginHref: string;
  onRetry: () => void;
}) {
  const copy = failure.outcome === "NOT_VALID" ? NOT_FOUND_COPY : OUTCOMES[failure.outcome];
  const action = OUTCOMES[failure.outcome].action;
  return (
    <Alert variant="error" title={copy.title}>
      <div className="stack-sm">
        <p>{copy.body}</p>
        {failure.outcome === "RATE_LIMITED" && failure.retryAfterSeconds ? (
          <p>
            Inténtalo de nuevo en {failure.retryAfterSeconds}{" "}
            {failure.retryAfterSeconds === 1 ? "segundo" : "segundos"}.
          </p>
        ) : null}
        {action === "retry" ? (
          <div>
            <Button variant="secondary" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : null}
        {action === "login" ? (
          <p>
            <Link href={loginHref}>Iniciar sesión</Link>
          </p>
        ) : null}
        {action === "new-quotation" && productId ? (
          <p>
            <Link href={`/products/${encodeURIComponent(productId)}`}>
              Solicitar una nueva cotización
            </Link>
          </p>
        ) : null}
      </div>
    </Alert>
  );
}

/**
 * "Confirmar pedido" from the quotation page. The customer first sees a summary (price, delivery
 * time, validity) and confirms explicitly. The server decides whether the quotation can be
 * confirmed (`can_confirm`); the page only adds the clock, so a quotation that expires while the
 * page is open stops offering the button.
 */
export function ConfirmQuotation({ quotation }: { quotation: Quotation }) {
  const router = useRouter();
  const now = useNow();
  const [reviewing, setReviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // Set synchronously, so two clicks in the same tick cannot both send the request.
  const inFlight = useRef(false);
  const loginHref = loginUrlFor(`/quotations/${quotation.id}`);
  const productId = quotation.product?.id;

  const confirmed = quotation.status === "ACCEPTED" || quotation.order_id != null;
  const expired =
    quotation.status === "EXPIRED" || countdownUntil(quotation.expires_at, now).expired;

  async function onConfirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      const order = await confirmQuotation(quotation.id);
      // Keep the button disabled while the browser moves to the order.
      router.push(`/orders/${encodeURIComponent(order.id)}`);
    } catch (error) {
      setFailure({
        outcome: outcomeForError(error),
        retryAfterSeconds: isApiError(error) ? error.retryAfterSeconds : undefined,
      });
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  if (confirmed) {
    return (
      <Alert variant="info" title={OUTCOMES.ALREADY_CONFIRMED.title}>
        <p>{OUTCOMES.ALREADY_CONFIRMED.body}</p>
      </Alert>
    );
  }
  if (quotation.status === "EXPIRED" || (quotation.status === "SENT" && expired)) {
    return (
      <Alert variant="error" title={OUTCOMES.QUOTATION_EXPIRED.title}>
        <p>{OUTCOMES.QUOTATION_EXPIRED.body}</p>
        {productId ? (
          <p>
            <Link href={`/products/${encodeURIComponent(productId)}`}>
              Solicitar una nueva cotización
            </Link>
          </p>
        ) : null}
      </Alert>
    );
  }
  if (!quotation.can_confirm) return null;

  const finalFailure = failure !== null && OUTCOMES[failure.outcome].final;
  const total = quotation.total_price;
  const days = quotation.stage_durations?.total;

  return (
    <div className="stack-sm confirm-action">
      {failure ? (
        <FailureNotice
          failure={failure}
          productId={productId}
          loginHref={loginHref}
          onRetry={onConfirm}
        />
      ) : null}
      {finalFailure ? null : reviewing ? (
        <Card title="Confirma tu pedido">
          <div className="stack-sm">
            <dl className="definition-list">
              <div className="definition-row">
                <dt>Precio total</dt>
                <dd>{total ? formatMoney(total.amount, total.currency) : "No disponible"}</dd>
              </div>
              <div className="definition-row">
                <dt>Plazo</dt>
                <dd>
                  {days
                    ? `${formatDecimal(days)} ${days === "1" ? "día hábil" : "días hábiles"}`
                    : "No disponible"}
                  {quotation.estimated_delivery_date
                    ? ` (entrega estimada: ${formatDateOnly(quotation.estimated_delivery_date)})`
                    : ""}
                </dd>
              </div>
              <div className="definition-row">
                <dt>Vigencia</dt>
                <dd>Hasta el {formatDateTimeWithZone(quotation.expires_at)}</dd>
              </div>
            </dl>
            <p className="muted">
              Al confirmar, reservamos los materiales para tu pedido. Te enviaremos un correo con la
              confirmación.
            </p>
            <div className="actions">
              <Button onClick={onConfirm} loading={submitting}>
                Sí, confirmar pedido
              </Button>
              <Button variant="secondary" onClick={() => setReviewing(false)} disabled={submitting}>
                Cancelar
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div>
          <Button onClick={() => setReviewing(true)}>Confirmar pedido</Button>
        </div>
      )}
    </div>
  );
}
