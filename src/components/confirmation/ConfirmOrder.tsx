"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ConfigurationCard,
  Estimate,
  Expiration,
  Price,
} from "@/components/quotations/QuotationDetail";
import { OrderSummary } from "@/components/orders/OrderDetail";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { listProductParameters } from "@/lib/api/catalog";
import { confirmOrder, previewConfirmation } from "@/lib/api/confirmations";
import { isApiError } from "@/lib/api/errors";
import type { ConfirmationPreview, Order, ProductParameter } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthProvider";
import { loginUrlFor } from "@/lib/auth/redirect";
import { OUTCOMES, outcomeForError, outcomeForReason } from "@/lib/confirmation/outcomes";
import type { OutcomeKey } from "@/lib/confirmation/outcomes";
import { describeConfiguration } from "@/lib/quotations/configuration";
import { useResource } from "@/lib/useResource";

interface Failure {
  outcome: OutcomeKey;
  retryAfterSeconds?: number;
}

/**
 * Friendly copy for an outcome, plus the next step it offers. Only the stable outcome key is used.
 * The API message, code and correlation id are not displayed.
 */
function OutcomeNotice({
  outcome,
  retryAfterSeconds,
  productId,
  orderId,
  quotationId,
  loginHref,
  onRetry,
}: {
  outcome: OutcomeKey;
  retryAfterSeconds?: number;
  productId?: string | null;
  orderId?: string | null;
  quotationId?: string | null;
  loginHref: string;
  onRetry?: () => void;
}) {
  const copy = OUTCOMES[outcome];
  const variant = outcome === "ALREADY_CONFIRMED" ? "info" : "error";
  return (
    <Alert variant={variant} title={copy.title}>
      <div className="stack-sm">
        <p>{copy.body}</p>
        {outcome === "RATE_LIMITED" && retryAfterSeconds ? (
          <p>
            Try again in {retryAfterSeconds} {retryAfterSeconds === 1 ? "second" : "seconds"}.
          </p>
        ) : null}
        {copy.action === "retry" && onRetry ? (
          <div>
            <Button variant="secondary" onClick={onRetry}>
              Try again
            </Button>
          </div>
        ) : null}
        {copy.action === "login" ? (
          <p>
            <Link href={loginHref}>Log in</Link>
          </p>
        ) : null}
        {copy.action === "new-quotation" ? (
          <p>
            {productId ? (
              <Link href={`/products/${encodeURIComponent(productId)}`}>
                Request a new quotation
              </Link>
            ) : (
              <Link href="/">Browse products to request a new quotation</Link>
            )}
          </p>
        ) : null}
        {copy.action === "quotations" ? (
          <p>
            {orderId ? (
              <Link href={`/orders/${encodeURIComponent(orderId)}`}>View your order</Link>
            ) : quotationId ? (
              <Link href={`/quotations/${encodeURIComponent(quotationId)}`}>
                View the quotation
              </Link>
            ) : (
              <Link href="/quotations">My quotations</Link>
            )}
          </p>
        ) : null}
        {copy.action === "home" ? (
          <p>
            <Link href="/">Go to the home page</Link>
          </p>
        ) : null}
      </div>
    </Alert>
  );
}

function Summary({
  preview,
  authenticated,
}: {
  preview: ConfirmationPreview;
  authenticated: boolean;
}) {
  const { quotation } = preview;
  // The catalog needs a session. Anonymous visitors see the raw parameter names.
  const definitions = useResource<ProductParameter[] | null>(
    `definitions:${quotation.product?.id ?? "none"}:${authenticated}`,
    async (signal) => {
      if (!authenticated || !quotation.product?.id) return null;
      try {
        return await listProductParameters(quotation.product.id, signal);
      } catch {
        return null;
      }
    },
  );
  const rows = describeConfiguration(
    quotation.configuration ?? {},
    definitions.status === "ready" ? definitions.data : null,
  );
  return (
    <div className="stack">
      <h2>{quotation.product?.name ?? "Quotation"}</h2>
      <ConfigurationCard rows={rows} />
      <Price quotation={quotation} />
      <Estimate quotation={quotation} />
      <Expiration quotation={quotation} />
    </div>
  );
}

/**
 * The confirmation page. Opening it only calls the read-only preview. The order is created only when
 * the customer presses the button. The token is never logged, stored or displayed.
 */
export function ConfirmOrder({ token }: { token: string }) {
  const { status } = useAuth();
  const router = useRouter();
  const preview = useResource(`confirmation:${token}`, (signal) =>
    previewConfirmation(token, signal),
  );
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  // Set synchronously, so two clicks in the same tick cannot both send the request.
  const inFlight = useRef(false);

  const loginHref = loginUrlFor(`/confirm/${token}`);

  async function onConfirm() {
    if (inFlight.current) return;
    if (status === "anonymous") {
      router.push(loginHref);
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      setOrder(await confirmOrder(token));
    } catch (error) {
      setFailure({
        outcome: outcomeForError(error),
        retryAfterSeconds: isApiError(error) ? error.retryAfterSeconds : undefined,
      });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  let content;
  if (preview.status === "loading") {
    content = <Spinner label="Loading your quotation" />;
  } else if (preview.status === "error") {
    const outcome = outcomeForError(preview.error);
    content = (
      <OutcomeNotice
        outcome={outcome}
        retryAfterSeconds={isApiError(preview.error) ? preview.error.retryAfterSeconds : undefined}
        loginHref={loginHref}
        onRetry={preview.reload}
      />
    );
  } else if (order) {
    content = (
      <div className="stack">
        <Alert variant="success" title="Your order is confirmed">
          <p>Thank you. The materials are reserved for your order.</p>
          <p>
            <Link href={`/orders/${encodeURIComponent(order.id)}`}>View your order</Link>
          </p>
        </Alert>
        <OrderSummary
          order={order}
          disclaimer={preview.data.quotation.estimate_disclaimer}
          headingLevel={2}
        />
      </div>
    );
  } else {
    const data = preview.data;
    const productId = data.quotation.product?.id;
    const finalFailure = failure && OUTCOMES[failure.outcome].final ? failure : null;
    content = (
      <div className="stack">
        {!data.can_confirm ? (
          <OutcomeNotice
            outcome={outcomeForReason(data.reason)}
            productId={productId}
            orderId={data.quotation.order_id}
            quotationId={data.quotation.id}
            loginHref={loginHref}
          />
        ) : null}
        {failure ? (
          <OutcomeNotice
            outcome={failure.outcome}
            retryAfterSeconds={failure.retryAfterSeconds}
            productId={productId}
            loginHref={loginHref}
          />
        ) : null}
        {data.can_confirm && !finalFailure ? (
          <div className="stack-sm confirm-action">
            {status === "anonymous" ? (
              <p className="muted">
                You need to log in to confirm. You will come back to this page.
              </p>
            ) : null}
            <div>
              <Button onClick={onConfirm} loading={submitting} disabled={status === "loading"}>
                Confirm order
              </Button>
            </div>
          </div>
        ) : null}
        <Summary preview={data} authenticated={status === "authenticated"} />
      </div>
    );
  }

  return (
    <div className="stack">
      <h1>Confirm your order</h1>
      {content}
    </div>
  );
}
