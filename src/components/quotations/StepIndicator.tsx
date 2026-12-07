import type { QuotationStatusValue } from "@/lib/api/types";
import { PROGRESS_STEPS, progressStepIndex } from "@/lib/quotations/status";
/**
 * The six progress steps as an ordered list. The current step has aria-current="step". Each item
 * also carries a symbol and visually hidden text, so colour is not the only signal.
 */
export function StepIndicator({ status }: { status: QuotationStatusValue }) {
  const current = progressStepIndex(status);
  return (
    <ol className="steps" aria-label="Progreso de la cotización">
      {PROGRESS_STEPS.map((step, index) => {
        // SENT is the last step: when it is reached every step is done.
        const done = index < current || (index === current && status === "SENT");
        const active = index === current && !done;
        const state = done ? "done" : active ? "current" : "upcoming";
        return (
          <li
            key={step.status}
            className={`step step-${state}`}
            aria-current={active ? "step" : undefined}
          >
            <span className="step-marker" aria-hidden="true">
              {done ? "✓" : active ? "●" : "○"}
            </span>
            <span>
              {step.label}
              <span className="sr-only">
                {done ? " (completado)" : active ? " (en curso)" : " (pendiente)"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
