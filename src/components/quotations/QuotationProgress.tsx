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
      Referencia: <code>{id}</code>
    </p>
  );
  switch (status.status) {
    case "SENT":
      return (
        <Alert variant="success" title="La cotización se envió a tu correo">
          <p>
            Revisa tu bandeja de entrada. La cotización también está disponible aquí en cualquier
            momento.
          </p>
        </Alert>
      );
    case "ACCEPTED":
      return (
        <Alert variant="success" title="Esta cotización fue aceptada">
          <p>Puedes ver el detalle y el pedido desde la página de la cotización.</p>
        </Alert>
      );
    case "FAILED":
      return (
        <Alert variant="error" title="No pudimos preparar tu cotización">
          <p>{friendlyFailureMessage(status.failure_reason)}</p>
          {reference}
        </Alert>
      );
    case "REQUIRES_REVIEW":
      return (
        <Alert variant="info" title="Estamos revisando tu solicitud">
          <p>
            Tu solicitud necesita una revisión manual antes de que podamos enviarte una cotización.
            {status.failure_reason ? ` ${friendlyFailureMessage(status.failure_reason)}` : ""}
          </p>
          {reference}
        </Alert>
      );
    case "EXPIRED":
      return (
        <Alert variant="info" title="Esta cotización venció">
          <p>
            Pide una nueva cotización desde la página del producto para obtener un precio vigente.
          </p>
        </Alert>
      );
    default: {
      const step = PROGRESS_STEPS[progressStepIndex(status.status)];
      return (
        <Alert variant="info" title="Estamos preparando tu cotización">
          <p>Paso actual: {step?.label ?? "En proceso"}. Esta página se actualiza sola.</p>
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
      ? "La cotización se envió a tu correo."
      : `Estado de la cotización: ${STATUS_LABEL[status.status] ?? "actualizado"}`
    : "";
  if (notFound) {
    return (
      <div className="stack">
        <Alert variant="error" title="Cotización no encontrada">
          Esta cotización no existe o no es tuya.
        </Alert>
        <p>
          <Link href="/quotations">Mis cotizaciones</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="stack">
      <h1>Tu cotización</h1>
      {/* Screen reader announcements of every status change. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {trouble ? (
        <Alert variant="error" title="Tenemos problemas para consultar el estado">
          La conexión o el servidor no responde. Seguimos intentando y esta página se actualizará
          cuando vuelva a funcionar.
        </Alert>
      ) : null}
      {status === null ? (
        trouble ? null : (
          <Spinner label="Consultando el estado de la cotización" />
        )
      ) : (
        <>
          <Outcome status={status} id={id} />
          {showSteps ? <StepIndicator status={status.status} /> : null}
        </>
      )}
      <p className="actions">
        <Link href={`/quotations/${encodeURIComponent(id)}`}>Ver detalle de la cotización</Link>
        <Link href="/quotations">Mis cotizaciones</Link>
        <Link href="/">Volver a los productos</Link>
      </p>
    </div>
  );
}
