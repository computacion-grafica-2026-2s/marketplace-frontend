"use client";
import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { Spinner } from "@/components/ui/Spinner";
import type { QuotationStatus } from "@/lib/api/types";
import { friendlyFailureMessage } from "@/lib/quotations/failure";
import { PROGRESS_STEPS, STATUS_LABEL, progressStepIndex } from "@/lib/quotations/status";
import { useQuotationStatus } from "@/lib/quotations/useQuotationStatus";
import { StepIndicator } from "./StepIndicator";
function Outcome({ status, id }: { status: QuotationStatus; id: string }) {
  const reference = (
    <p className="alert-ref">
      Reference: <code>{id}</code>
    </p>
  );
  switch (status.status) {
    case "SENT":
      return (
        <Alert variant="success" title="The quotation was emailed to you">
          <p>Check your inbox. The quotation is also available here at any time.</p>
        </Alert>
      );
    case "ACCEPTED":
      return (
        <Alert variant="success" title="This quotation was accepted">
          <p>You can see the details and the order from the quotation page.</p>
        </Alert>
      );
    case "FAILED":
      return (
        <Alert variant="error" title="We could not prepare your quotation">
          <p>{friendlyFailureMessage(status.failure_reason)}</p>
          {reference}
        </Alert>
      );
    case "REQUIRES_REVIEW":
      return (
        <Alert variant="info" title="We are reviewing your request">
          <p>
            Your request needs a manual review before we can send a quotation.
            {status.failure_reason ? ` ${friendlyFailureMessage(status.failure_reason)}` : ""}
          </p>
          {reference}
        </Alert>
      );
    case "EXPIRED":
      return (
        <Alert variant="info" title="This quotation has expired">
          <p>Request a new quotation from the product page to get a current price.</p>
        </Alert>
      );
    default: {
      const step = PROGRESS_STEPS[progressStepIndex(status.status)];
      return (
        <Alert variant="info" title="We are preparing your quotation">
          <p>Current step: {step?.label ?? "Working on it"}. This page updates by itself.</p>
        </Alert>
      );
    }
  }
}
/** Progress page content: polls the status and shows the step indicator or the final state. */
export function QuotationProgress({ id }: { id: string }) {
  const { status, trouble, notFound } = useQuotationStatus(id);
  const showSteps = status !== null && progressStepIndex(status.status) >= 0;
  const announcement = status
    ? status.status === "SENT"
      ? "The quotation was emailed to you."
      : `Quotation status: ${STATUS_LABEL[status.status] ?? "updated"}`
    : "";
  if (notFound) {
    return (
      <div className="stack">
        <Alert variant="error" title="Quotation not found">
          This quotation does not exist or is not yours.
        </Alert>
        <p>
          <Link href="/quotations">My quotations</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="stack">
      <h1>Your quotation</h1>
      {/* Screen reader announcements of every status change. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {trouble ? (
        <Alert variant="error" title="We are having trouble checking the status">
          The connection or the server is not answering. We keep trying, and this page updates when
          it works again.
        </Alert>
      ) : null}
      {status === null ? (
        trouble ? null : (
          <Spinner label="Checking quotation status" />
        )
      ) : (
        <>
          <Outcome status={status} id={id} />
          {showSteps ? <StepIndicator status={status.status} /> : null}
        </>
      )}
      <p className="actions">
        <Link href={`/quotations/${encodeURIComponent(id)}`}>View quotation details</Link>
        <Link href="/quotations">My quotations</Link>
        <Link href="/">Back to products</Link>
      </p>
    </div>
  );
}
