import type { QuotationStatusValue } from "@/lib/api/types";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/quotations/status";
const ICON = { progress: "…", success: "✓", warning: "!", error: "✕", neutral: "–" } as const;
/** Status pill. The text label always accompanies the colour and the symbol. */
/** A status this UI does not know yet (a newer backend) gets a neutral badge and a generic label. */
export function StatusBadge({ status }: { status: QuotationStatusValue }) {
  const tone = STATUS_TONE[status] ?? "neutral";
  return (
    <span className={`badge badge-${tone}`} data-status={status}>
      <span aria-hidden="true">{ICON[tone]}</span> {STATUS_LABEL[status] ?? "Estado no disponible"}
    </span>
  );
}
